import { describe, expect, it, vi } from "vitest";
import { handleQuestionsRoute } from "../../backend/src/domains/questions.js";
import { handleAssignmentsRoute } from "../../backend/src/domains/assignments.js";
import { handleSubmissionsRoute } from "../../backend/src/domains/submissions.js";
import { handleParentRoute } from "../../backend/src/domains/parent.js";
import { handleGoalsRoute } from "../../backend/src/domains/goals.js";
import { handleNotificationsRoute } from "../../backend/src/domains/notifications.js";
import { handleFeedbackRoute } from "../../backend/src/domains/feedback.js";
import { handleMejinRoute } from "../../backend/src/domains/mejin.js";
import { recordAdminAudit } from "../../backend/src/domains/audit.js";
import { handleLearningRoute } from "../../backend/src/domains/learning.js";

const claims = { sub: "student-1", email: "student@example.test" };
const student = { role: "Student", cognitoSub: claims.sub, displayName: "Student" };
const teacher = { role: "Teacher", cognitoSub: "teacher-1", displayName: "Teacher" };
const parent = { role: "Parent", cognitoSub: "parent-1" };
const body = (response) => JSON.parse(response.body);
const assignment = { PK: "ASSIGNMENT#a1", SK: "META", id: "a1", ownerSub: "teacher-1", classroomId: "c1", status: "published", questions: [{ questionId: "q1", type: "multiple-choice", answer: "A", explanation: "Because A", points: 2 }, { questionId: "q2", type: "essay", answer: "secret rubric", explanation: "private", points: 3 }] };

describe("Phase 2B / Phase 4 — serverless business domains", () => {
  it("stores immutable question snapshots and increments version on edits", async () => {
    const send = vi.fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ Item: { ...assignment, PK: "QUESTION#q1", SK: "META", id: "q1", status: "active", currentVersion: 1, title: "Old", prompt: "Old prompt", type: "multiple-choice", options: ["A", "B"], answer: "A", ownerSub: teacher.cognitoSub } })
      .mockResolvedValueOnce({});
    const client = { send };
    const created = await handleQuestionsRoute({ method: "POST", path: "/api/v1/questions", claims: { sub: teacher.cognitoSub }, account: teacher, documentClient: client, body: { title: "Q", prompt: "Choose", type: "multiple-choice", options: ["A", "B"], answer: "A", explanation: "A is right", points: 2 } });
    expect(created.statusCode).toBe(201);
    const createTx = send.mock.calls[0][0].input.TransactItems;
    expect(createTx.some((item) => item.Put?.Item.SK === "VERSION#000001")).toBe(true);
    const edited = await handleQuestionsRoute({ method: "PATCH", path: "/api/v1/questions/q1", claims: { sub: teacher.cognitoSub }, account: teacher, documentClient: client, body: { title: "New" } });
    expect(edited.statusCode).toBe(200);
    const editTx = send.mock.calls[2][0].input.TransactItems;
    expect(editTx[0].Update.ConditionExpression).toContain("currentVersion = :old");
    expect(editTx[1].Put.Item).toMatchObject({ SK: "VERSION#000002", version: 2, snapshot: { title: "New", prompt: "Old prompt" } });
  });

  it("redacts correct answers and explanations from enrolled Student assignment reads", async () => {
    const send = vi.fn().mockResolvedValueOnce({ Item: assignment }).mockResolvedValueOnce({ Item: { studentSub: claims.sub } });
    const response = await handleAssignmentsRoute({ method: "GET", path: "/api/v1/assignments/a1", claims, account: student, documentClient: { send } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data.questions[0]).not.toHaveProperty("answer");
    expect(body(response).data.questions[0]).not.toHaveProperty("explanation");
    expect(body(response).data.questions[1]).not.toHaveProperty("answer");
  });

  it("uses conditional submission writes and grades objective items server-side", async () => {
    const send = vi.fn().mockResolvedValueOnce({ Item: assignment }).mockResolvedValueOnce({ Item: { studentSub: claims.sub } }).mockResolvedValueOnce({});
    const response = await handleSubmissionsRoute({ method: "POST", path: "/api/v1/assignments/a1/submissions", claims, account: student, documentClient: { send }, body: { answers: { q1: "A", q2: "My response" } } });
    expect(response.statusCode).toBe(201);
    expect(body(response).data.autoGrade).toMatchObject({ earned: 2, possible: 5, needsReview: true });
    const tx = send.mock.calls[2][0].input.TransactItems;
    expect(tx[0].Put.ConditionExpression).toContain("attribute_not_exists(PK)");
    expect(tx[2].Update.UpdateExpression).toContain("assignmentSubmissionCount");
    expect(tx[0].Put.Item.autoGrade.results[0]).toMatchObject({ correct: true, pointsEarned: 2 });
    expect(tx[0].Put.Item.autoGrade.results[1].status).toBe("needs_review");
  });

  it("uses a transactional approved-parent marker to enforce one approved Parent per Student", async () => {
    const send = vi.fn().mockResolvedValueOnce({ Items: [{ connectionId: "conn-1", parentSub: "parent-1", studentSub: claims.sub, status: "pending" }] }).mockResolvedValueOnce({});
    const response = await handleParentRoute({ method: "POST", path: "/api/v1/parent/connections/conn-1/approve", claims, account: student, documentClient: { send } });
    expect(response.statusCode).toBe(200);
    const tx = send.mock.calls[1][0].input.TransactItems;
    expect(tx[2].Put.Item).toMatchObject({ PK: `STUDENT#${claims.sub}`, SK: "APPROVED_PARENT", parentSub: "parent-1" });
    expect(tx[2].Put.ConditionExpression).toContain("attribute_not_exists(PK)");
  });

  it("allows an approved Parent to update and delete their linked Student's goals", async () => {
    const goal = { PK: `STUDENT#${claims.sub}`, SK: "GOAL#g1", id: "g1", studentSub: claims.sub, title: "Practice", deadline: "2099-01-01", targetValue: 5 };
    const updateSend = vi.fn().mockResolvedValueOnce({ Items: [{ studentSub: claims.sub, status: "approved" }] }).mockResolvedValueOnce({ Item: goal }).mockResolvedValueOnce({ Attributes: { ...goal, title: "Practice daily" } });
    const updated = await handleGoalsRoute({ method: "PATCH", path: "/api/v1/goals/g1", claims: { sub: parent.cognitoSub }, account: parent, documentClient: { send: updateSend }, body: { title: "Practice daily" } });
    expect(updated.statusCode).toBe(200);
    expect(updateSend.mock.calls[2][0].input.Key).toEqual({ PK: goal.PK, SK: goal.SK });
    const deleteSend = vi.fn().mockResolvedValueOnce({ Items: [{ studentSub: claims.sub, status: "approved" }] }).mockResolvedValueOnce({ Item: goal }).mockResolvedValueOnce({});
    const deleted = await handleGoalsRoute({ method: "DELETE", path: "/api/v1/goals/g1", claims: { sub: parent.cognitoSub }, account: parent, documentClient: { send: deleteSend } });
    expect(deleted.statusCode).toBe(200);
    expect(deleteSend.mock.calls[2][0].input.ConditionExpression).toContain("attribute_exists(PK)");
  });

  it("persists every quiz attempt and returns only the Student's own answers and score", async () => {
    const send = vi.fn().mockResolvedValueOnce({});
    const created = await handleSubmissionsRoute({ method: "POST", path: "/api/v1/quizzes/attempts", claims, account: student, documentClient: { send }, body: { quizId: "html-css-quiz", answers: { q00: 0, q01: 0, q02: 0 } } });
    expect(created.statusCode).toBe(201);
    const responseData = body(created).data;
    expect(responseData).toMatchObject({ quizId: "html-css-quiz", answers: { q00: 0, q01: 0, q02: 0 }, grade: { earned: 1, possible: 3 }, xpAwarded: 13 });
    expect(responseData).not.toHaveProperty("results");
    expect(JSON.stringify(responseData)).not.toMatch(/explanation|correctAnswer|answerKey/i);
    const writes = send.mock.calls[0][0].input.TransactItems;
    expect(writes).toHaveLength(3);
    expect(writes[0].Put.Item).toMatchObject({ entityType: "QUIZ_ATTEMPT", userPK: `USER#${claims.sub}`, answers: { q00: 0, q01: 0, q02: 0 } });
    expect(writes[0].Put.Item.results[0]).toMatchObject({ questionId: "q00", correct: true });
    expect(writes[1].Update.UpdateExpression).toContain("ADD xp :xp");
    expect(writes[2].Put.Item).toMatchObject({ entityType: "ACTIVITY", type: "QUIZ_COMPLETED", userSK: expect.stringMatching(/^ACTIVITY#/) });

    const listSend = vi.fn().mockResolvedValueOnce({ Items: [{ id: "attempt-1", quizId: "html-css-quiz", answers: { q00: 0, q01: 0, q02: 0 }, results: [{ questionId: "q00", correct: true }], grade: { earned: 1, possible: 3 }, createdAt: "2026-12-02T00:00:00.000Z" }], LastEvaluatedKey: { PK: "STUDENT#student-1", SK: "QUIZATTEMPT#next" } });
    const listed = await handleSubmissionsRoute({ method: "GET", path: "/api/v1/quizzes/attempts", claims, account: student, documentClient: { send: listSend }, query: { limit: "1" } });
    expect(listed.statusCode).toBe(200);
    expect(body(listed).data[0]).toMatchObject({ answers: { q00: 0, q01: 0, q02: 0 }, grade: { earned: 1, possible: 3 } });
    expect(body(listed).data[0]).not.toHaveProperty("results");
    expect(body(listed).meta.nextCursor).toBeTruthy();
    expect(listSend.mock.calls[0][0].input.IndexName).toBe("UserRecordsIndex");

    const incompleteSend = vi.fn();
    const incomplete = await handleSubmissionsRoute({ method: "POST", path: "/api/v1/quizzes/attempts", claims, account: student, documentClient: { send: incompleteSend }, body: { quizId: "html-css-quiz", answers: { q00: 0 } } });
    expect(incomplete.statusCode).toBe(400);
    expect(incompleteSend).not.toHaveBeenCalled();
  });

  it("supports Student goal CRUD metadata without requiring an optional deadline", async () => {
    const createdSend = vi.fn().mockResolvedValueOnce({});
    const created = await handleGoalsRoute({ method: "POST", path: "/api/v1/goals", claims, account: student, documentClient: { send: createdSend }, body: { title: "Finish HTML path", description: "One path", type: "path", targetPathId: "html-css", targetCount: 4, targetValue: 4 } });
    expect(created.statusCode).toBe(201);
    expect(body(created).data).toMatchObject({ title: "Finish HTML path", type: "path", targetPathId: "html-css", targetCount: 4, currentValue: 0 });
    expect(body(created).data).not.toHaveProperty("deadline");

    const getSend = vi.fn().mockResolvedValueOnce({ Items: [body(created).data] });
    const listed = await handleGoalsRoute({ method: "GET", path: "/api/v1/goals", claims, account: student, documentClient: { send: getSend } });
    expect(body(listed).data).toHaveLength(1);
    expect(getSend.mock.calls[0][0].input.ExpressionAttributeValues[":prefix"]).toBe("GOAL#");

    const patchSend = vi.fn().mockResolvedValueOnce({ Item: body(created).data }).mockResolvedValueOnce({ Attributes: { ...body(created).data, type: "lessons", targetCount: 6, title: "Finish six lessons" } });
    const updated = await handleGoalsRoute({ method: "PATCH", path: `/api/v1/goals/${body(created).data.id}`, claims, account: student, documentClient: { send: patchSend }, body: { type: "lessons", targetCount: 6, title: "Finish six lessons" } });
    expect(body(updated).data).toMatchObject({ type: "lessons", targetCount: 6, title: "Finish six lessons" });

    const deleteSend = vi.fn().mockResolvedValueOnce({ Item: body(created).data }).mockResolvedValueOnce({});
    const deleted = await handleGoalsRoute({ method: "DELETE", path: `/api/v1/goals/${body(created).data.id}`, claims, account: student, documentClient: { send: deleteSend } });
    expect(body(deleted).data).toMatchObject({ deleted: true });
  });

  it("scopes notifications to the authenticated user and persists authenticated feedback", async () => {
    const notificationSend = vi.fn().mockResolvedValueOnce({ Items: [{ PK: `USER#${claims.sub}`, SK: "NOTIFICATION#t#n1", id: "n1" }] });
    const notifications = await handleNotificationsRoute({ method: "GET", path: "/api/v1/notifications", claims, documentClient: { send: notificationSend } });
    expect(notifications.statusCode).toBe(200);
    expect(notificationSend.mock.calls[0][0].input.ExpressionAttributeValues[":pk"]).toBe(`USER#${claims.sub}`);
    const feedbackSend = vi.fn().mockResolvedValueOnce({});
    const feedback = await handleFeedbackRoute({ method: "POST", path: "/api/v1/feedback", claims, account: student, documentClient: { send: feedbackSend }, body: { message: "A helpful note" } });
    expect(feedback.statusCode).toBe(201);
    expect(feedbackSend.mock.calls[0][0].input.Item).toMatchObject({ PK: "FEEDBACK", userSub: claims.sub, message: "A helpful note" });
  });

  it("writes immutable Admin audit events and never exposes Mejin credentials in mock mode", async () => {
    const auditSend = vi.fn().mockResolvedValueOnce({});
    const event = await recordAdminAudit({ send: auditSend }, { adminSub: "admin-1", action: "account.role.changed", target: { userSub: claims.sub }, changes: { role: "Teacher" } });
    expect(event.PK).toBe("ADMIN#admin-1");
    expect(event.SK).toMatch(/^EVENT#/);
    expect(auditSend.mock.calls[0][0].input.ConditionExpression).toContain("attribute_not_exists(PK)");
    const previous = process.env.MEJIN_API_KEY; delete process.env.MEJIN_API_KEY;
    const mock = await handleMejinRoute({ method: "POST", path: "/api/v1/mejin/chat", claims, account: student, body: { messages: [{ role: "user", content: "Help me with JavaScript" }] } });
    expect(mock.statusCode).toBe(200);
    expect(body(mock).data).toMatchObject({ mode: "mock" });
    expect(JSON.stringify(body(mock))).not.toContain("MEJIN_API_KEY");
    const denied = await handleMejinRoute({ method: "POST", path: "/api/v1/mejin/chat", claims: { sub: "admin-1" }, account: { role: "Admin", cognitoSub: "admin-1" }, body: { messages: [{ role: "user", content: "Hi" }] } });
    expect(denied.statusCode).toBe(403);
    const provider = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: "Let's reason through it." } }] }) });
    vi.stubGlobal("fetch", provider); process.env.MEJIN_API_KEY = "private-provider-key";
    try {
      const live = await handleMejinRoute({ method: "POST", path: "/api/v1/mejin/chat", claims, account: student, body: { messages: [{ role: "user", content: "Explain a loop" }] } });
      expect(live.statusCode).toBe(200);
      expect(provider.mock.calls[0][1].headers.authorization).toBe("Bearer private-provider-key");
      expect(JSON.stringify(body(live))).not.toContain("private-provider-key");
    } finally {
      vi.unstubAllGlobals();
      if (previous === undefined) delete process.env.MEJIN_API_KEY; else process.env.MEJIN_API_KEY = previous;
    }
  });
});
