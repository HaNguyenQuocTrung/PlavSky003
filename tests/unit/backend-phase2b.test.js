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
import { handleAnalyticsRoute } from "../../backend/src/domains/analytics.js";
import { createHandler } from "../../backend/src/handler.js";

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

  it("archives and restores owned questions without rewriting immutable content versions", async () => {
    const archived = { PK: "QUESTION#q1", SK: "META", id: "q1", status: "archived", currentVersion: 3, ownerSub: teacher.cognitoSub };
    const send = vi.fn().mockResolvedValueOnce({ Item: archived }).mockResolvedValueOnce({});
    const response = await handleQuestionsRoute({ method: "PATCH", path: "/api/v1/questions/q1", claims: { sub: teacher.cognitoSub }, account: teacher, documentClient: { send }, body: { status: "active" } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data).toMatchObject({ id: "q1", status: "active", currentVersion: 3 });
    expect(send.mock.calls[1][0].input.TransactItems).toHaveLength(1);
    expect(send.mock.calls[1][0].input.TransactItems[0].Update.UpdateExpression).toContain("#status = :status");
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
    const send = vi.fn().mockResolvedValueOnce({ Item: assignment }).mockResolvedValueOnce({ Item: { studentSub: claims.sub } }).mockResolvedValueOnce({}).mockResolvedValueOnce({});
    const response = await handleSubmissionsRoute({ method: "POST", path: "/api/v1/assignments/a1/submissions", claims, account: student, documentClient: { send }, body: { answers: { q1: "A", q2: "My response" } } });
    expect(response.statusCode).toBe(201);
    expect(body(response).data.autoGrade).toMatchObject({ earned: 2, possible: 5, needsReview: true });
    expect(body(response).data.autoGrade).not.toHaveProperty("results");
    const tx = send.mock.calls[3][0].input.TransactItems;
    expect(tx[0].Put.ConditionExpression).toContain("attribute_not_exists(PK)");
    expect(tx.find((item) => item.Update?.UpdateExpression.includes("assignmentSubmissionCount"))).toBeTruthy();
    expect(tx.some((item) => item.Put?.Item.entityType === "NOTIFICATION")).toBe(true);
    expect(tx[0].Put.Item.autoGrade.results[0]).toMatchObject({ correct: true, pointsEarned: 2 });
    expect(tx[0].Put.Item.autoGrade.results[1].status).toBe("needs_review");
  });

  it("saves Student assignment drafts and submits them through a conditional state transition", async () => {
    const published = { ...assignment, dueAt: "2099-01-01T00:00:00.000Z", opensAt: "2026-01-01T00:00:00.000Z" };
    const draftSend = vi.fn().mockResolvedValueOnce({ Item: published }).mockResolvedValueOnce({ Item: { studentSub: claims.sub } }).mockResolvedValueOnce({}).mockResolvedValueOnce({});
    const draft = await handleSubmissionsRoute({ method: "PUT", path: "/api/v1/assignments/a1/submissions/draft", claims, account: student, documentClient: { send: draftSend }, body: { answers: { q1: "A" } } });
    expect(draft.statusCode).toBe(201);
    expect(body(draft).data).toMatchObject({ status: "in_progress", answers: { q1: "A" } });
    expect(draftSend.mock.calls[3][0].input.ConditionExpression).toContain("attribute_not_exists(PK)");

    const existingDraft = { id: "draft-1", status: "in_progress", updatedAt: "2026-12-02T00:00:00.000Z" };
    const submitSend = vi.fn().mockResolvedValueOnce({ Item: published }).mockResolvedValueOnce({ Item: { studentSub: claims.sub } }).mockResolvedValueOnce({ Item: existingDraft }).mockResolvedValueOnce({});
    const submitted = await handleSubmissionsRoute({ method: "POST", path: "/api/v1/assignments/a1/submissions", claims, account: student, documentClient: { send: submitSend }, body: { answers: { q1: "A", q2: "My response" } } });
    expect(submitted.statusCode).toBe(201);
    expect(body(submitted).data.id).toBe("draft-1");
    expect(body(submitted).data.autoGrade).not.toHaveProperty("results");
    expect(submitSend.mock.calls[3][0].input.TransactItems[0].Update.ExpressionAttributeValues[":inProgress"]).toBe("in_progress");
  });

  it("returns a Student's own submission without internal answer-key grading results", async () => {
    const stored = { ...assignment, autoGrade: { earned: 2, possible: 5, needsReview: true, results: [{ questionId: "q1", correct: true }] }, answers: { q1: "A" } };
    const send = vi.fn().mockResolvedValueOnce({ Item: assignment }).mockResolvedValueOnce({ Item: { studentSub: claims.sub } }).mockResolvedValueOnce({ Item: stored });
    const response = await handleSubmissionsRoute({ method: "GET", path: `/api/v1/assignments/a1/submissions/${claims.sub}`, claims, account: student, documentClient: { send } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data.answers).toEqual({ q1: "A" });
    expect(body(response).data.autoGrade).not.toHaveProperty("results");
    expect(body(response).data).not.toHaveProperty("PK");
  });

  it("records immutable teacher grading history and supports feedback on auto-graded work", async () => {
    const pending = { ...assignment, status: "submitted", updatedAt: "2026-12-02T00:00:00.000Z", autoGrade: { earned: 2, possible: 5, needsReview: true } };
    const send = vi.fn().mockResolvedValueOnce({ Item: assignment }).mockResolvedValueOnce({ Item: pending }).mockResolvedValueOnce({});
    const graded = await handleSubmissionsRoute({ method: "PATCH", path: "/api/v1/assignments/a1/submissions/student-1/grade", claims: { sub: teacher.cognitoSub }, account: teacher, documentClient: { send }, body: { questionGrades: { q2: { score: 2, feedback: "Clear explanation" } }, earned: 4, feedback: "Good work" } });
    expect(graded.statusCode).toBe(200);
    const tx = send.mock.calls[2][0].input.TransactItems;
    expect(tx[0].Update.ConditionExpression).toContain("updatedAt = :previous");
    expect(tx[1].Put.Item).toMatchObject({ entityType: "GRADE_EVENT", grade: { earned: 4, questionGrades: { q2: { score: 2, feedback: "Clear explanation" } } } });
    expect(tx[2].Put.Item.event).toBe("manual_grade");

    const objectiveAssignment = { ...assignment, questions: [{ questionId: "q1", type: "multiple-choice", answer: "A", points: 2 }] };
    const autoGraded = { status: "graded", updatedAt: "2026-12-02T00:00:00.000Z", autoGrade: { earned: 2, possible: 2, needsReview: false }, grade: { earned: 2, possible: 2 } };
    const feedbackSend = vi.fn().mockResolvedValueOnce({ Item: objectiveAssignment }).mockResolvedValueOnce({ Item: autoGraded }).mockResolvedValueOnce({});
    const feedback = await handleSubmissionsRoute({ method: "PATCH", path: "/api/v1/assignments/a1/submissions/student-1/grade", claims: { sub: teacher.cognitoSub }, account: teacher, documentClient: { send: feedbackSend }, body: { feedback: "Excellent work", questionGrades: {} } });
    expect(feedback.statusCode).toBe(200);
    expect(body(feedback).data.grade).toMatchObject({ earned: 2, feedback: "Excellent work" });
  });

  it("restricts classroom analytics to the owning Teacher or an Admin", async () => {
    const send = vi.fn().mockResolvedValueOnce({ Item: { id: "c1", ownerSub: "another-teacher", status: "active" } });
    const response = await handleAnalyticsRoute({ method: "GET", path: "/api/v1/analytics/classrooms/c1", claims: { sub: teacher.cognitoSub }, account: teacher, documentClient: { send } });
    expect(response.statusCode).toBe(403);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("uses a transactional approved-parent marker to enforce one approved Parent per Student", async () => {
    const send = vi.fn().mockResolvedValueOnce({ Items: [{ connectionId: "conn-1", parentSub: "parent-1", studentSub: claims.sub, status: "pending" }] }).mockResolvedValueOnce({});
    const response = await handleParentRoute({ method: "POST", path: "/api/v1/parent/connections/conn-1/approve", claims, account: student, documentClient: { send } });
    expect(response.statusCode).toBe(200);
    const tx = send.mock.calls[1][0].input.TransactItems;
    const approvedMarker = tx.find((item) => item.Put?.Item.SK === "APPROVED_PARENT");
    expect(approvedMarker.Put.Item).toMatchObject({ PK: `STUDENT#${claims.sub}`, SK: "APPROVED_PARENT", parentSub: "parent-1" });
    expect(approvedMarker.Put.ConditionExpression).toContain("attribute_not_exists(PK)");
  });

  it("lists all Student-side AWS connection states with usable IDs and metadata", async () => {
    const requests = [
      { PK: `STUDENT#${claims.sub}`, SK: "CONNECTION#pending-1", connectionId: "pending-1", parentSub: "parent-1", parentName: "Pat Parent", status: "pending", createdAt: "2026-12-01T00:00:00.000Z" },
      { PK: `STUDENT#${claims.sub}`, SK: "CONNECTION#approved-1", id: "approved-1", parentSub: "parent-2", parentName: "Alex Parent", status: "approved", createdAt: "2026-12-02T00:00:00.000Z", updatedAt: "2026-12-03T00:00:00.000Z" },
      { PK: `STUDENT#${claims.sub}`, SK: "CONNECTION#rejected-1", connectionId: "rejected-1", parentSub: "parent-3", status: "rejected", createdAt: "2026-12-04T00:00:00.000Z" },
    ];
    const send = vi.fn().mockResolvedValueOnce({ Items: requests });
    const response = await handleParentRoute({ method: "GET", path: "/api/v1/parent/connections", claims, account: student, documentClient: { send } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data).toHaveLength(3);
    expect(body(response).data).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "pending-1", parentName: "Pat Parent", status: "pending", updatedAt: "2026-12-01T00:00:00.000Z" }),
      expect.objectContaining({ id: "approved-1", parentName: "Alex Parent", status: "approved" }),
      expect.objectContaining({ id: "rejected-1", parentName: "Parent", status: "rejected" }),
    ]));
    expect(send.mock.calls[0][0].input.ExpressionAttributeValues).toEqual({ ":pk": `STUDENT#${claims.sub}`, ":prefix": "CONNECTION#" });
  });

  it("writes a Student-accessible notification route and complete Student connection index item", async () => {
    const send = vi.fn()
      .mockResolvedValueOnce({ Item: { cognitoSub: claims.sub } })
      .mockResolvedValueOnce({ Item: { cognitoSub: claims.sub, role: "Student", status: "active", displayName: "Student", studentId: "PPSE260001" } })
      .mockResolvedValueOnce({ Items: [] })
      .mockResolvedValueOnce({});
    const response = await handleParentRoute({ method: "POST", path: "/api/v1/parent/connections/request", claims: { sub: "parent-1" }, account: { role: "Parent", displayName: "Pat Parent" }, documentClient: { send }, body: { studentId: "PPSE260001" } });
    expect(response.statusCode).toBe(201);
    const writes = send.mock.calls[3][0].input.TransactItems;
    expect(writes[1].Put.Item).toMatchObject({ PK: `STUDENT#${claims.sub}`, SK: expect.stringMatching(/^CONNECTION#/), id: body(response).data.id, parentName: "Pat Parent", status: "pending", createdAt: expect.any(String), updatedAt: expect.any(String) });
    expect(writes[3].Put.Item).toMatchObject({ route: "/dashboard", entityId: body(response).data.id });
  });

  it("lets a Student reject a pending AWS connection and updates the mirrored item", async () => {
    const link = { PK: `STUDENT#${claims.sub}`, SK: "CONNECTION#reject-1", id: "reject-1", connectionId: "reject-1", parentSub: "parent-1", studentSub: claims.sub, status: "pending" };
    const send = vi.fn().mockResolvedValueOnce({ Items: [link] }).mockResolvedValueOnce({});
    const response = await handleParentRoute({ method: "POST", path: "/api/v1/parent/connections/reject-1/reject", claims, account: student, documentClient: { send } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data).toEqual({ id: "reject-1", status: "rejected" });
    const tx = send.mock.calls[1][0].input.TransactItems;
    expect(tx[1].Update.Key).toEqual({ PK: `STUDENT#${claims.sub}`, SK: link.SK });
    expect(tx[1].Update.ExpressionAttributeValues[":status"]).toBe("rejected");
  });

  it("returns an approved Student in the Parent children list", async () => {
    const send = vi.fn().mockResolvedValueOnce({ Items: [{ id: "connection-1", studentSub: claims.sub, studentId: "PPSE260001", studentName: "Ada Learner", status: "approved", approvedAt: "2026-12-05T00:00:00.000Z" }] });
    const response = await handleParentRoute({ method: "GET", path: "/api/v1/parent/children", claims: { sub: parent.cognitoSub }, account: parent, documentClient: { send } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data).toEqual([{ studentSub: claims.sub, studentId: "PPSE260001", studentName: "Ada Learner", approvedAt: "2026-12-05T00:00:00.000Z" }]);
    expect(send.mock.calls[0][0].input.ExpressionAttributeValues).toEqual({ ":pk": `PARENT#${parent.cognitoSub}`, ":prefix": "CONNECTION#" });
  });

  it("returns connected Student assignment status and learning activity to the approved Parent without answer keys", async () => {
    const send = vi.fn()
      .mockResolvedValueOnce({ Item: { status: "approved", parentSub: parent.cognitoSub } })
      .mockResolvedValueOnce({ Item: { role: "Student", studentId: "PPSE260001", displayName: "Learner", xp: 42 } })
      .mockResolvedValueOnce({ Items: [{ pathId: "html", lessonId: "intro", completed: true }] })
      .mockResolvedValueOnce({ Items: [] })
      .mockResolvedValueOnce({ Items: [{ id: "attempt-1", quizId: "html-quiz", answers: { q1: 1 }, results: [{ correct: true }], grade: { earned: 2, possible: 3 }, createdAt: "2026-12-01T00:00:00.000Z" }] })
      .mockResolvedValueOnce({ Items: [{ classroomId: "classroom-1" }] })
      .mockResolvedValueOnce({ Items: [{ activityId: "activity-1", type: "LESSON_COMPLETED", lessonId: "intro", createdAt: "2026-12-01T00:00:00.000Z" }] })
      .mockResolvedValueOnce({ Items: [{ id: "assignment-1", assignmentId: "assignment-1" }] })
      .mockResolvedValueOnce({ Item: { id: "assignment-1", title: "HTML Basics", classroomName: "Web 101", dueAt: "2026-12-10T00:00:00.000Z", status: "published", totalPoints: 10 } })
      .mockResolvedValueOnce({ Item: { status: "graded", submittedAt: "2026-12-01T00:00:00.000Z", grade: { earned: 8, possible: 10, feedback: "Good work", questionGrades: { q1: { score: 8, feedback: "Clear" } } }, answers: { q1: "private response" } } });
    const response = await handleParentRoute({ method: "GET", path: `/api/v1/parent/children/${claims.sub}/overview`, claims: { sub: parent.cognitoSub }, account: parent, documentClient: { send } });
    expect(response.statusCode).toBe(200);
    expect(body(response).data.assignments[0]).toMatchObject({ id: "assignment-1", submissionStatus: "graded", score: 8, feedback: "Good work" });
    expect(body(response).data.quizAttempts[0]).not.toHaveProperty("answers");
    expect(body(response).data.quizAttempts[0]).not.toHaveProperty("results");
    expect(body(response).data.history[0]).toMatchObject({ id: "activity-1", date: "2026-12-01T00:00:00.000Z" });
  });

  it("allows an approved Parent to update and delete their linked Student's goals", async () => {
    const goal = { PK: `STUDENT#${claims.sub}`, SK: "GOAL#g1", id: "g1", studentSub: claims.sub, title: "Practice", deadline: "2099-01-01", targetValue: 5 };
    const updateSend = vi.fn().mockResolvedValueOnce({ Items: [{ studentSub: claims.sub, status: "approved" }] }).mockResolvedValueOnce({ Item: goal }).mockResolvedValueOnce({ Attributes: { ...goal, title: "Practice daily" } });
    const updated = await handleGoalsRoute({ method: "PATCH", path: "/api/v1/goals/g1", claims: { sub: parent.cognitoSub }, account: parent, documentClient: { send: updateSend }, body: { title: "Practice daily" } });
    expect(updated.statusCode).toBe(200);
    expect(updateSend.mock.calls[2][0].input.TransactItems[0].Update.Key).toEqual({ PK: goal.PK, SK: goal.SK });
    const deleteSend = vi.fn().mockResolvedValueOnce({ Items: [{ studentSub: claims.sub, status: "approved" }] }).mockResolvedValueOnce({ Item: goal }).mockResolvedValueOnce({});
    const deleted = await handleGoalsRoute({ method: "DELETE", path: "/api/v1/goals/g1", claims: { sub: parent.cognitoSub }, account: parent, documentClient: { send: deleteSend } });
    expect(deleted.statusCode).toBe(200);
    expect(deleteSend.mock.calls[2][0].input.TransactItems[0].Delete.ConditionExpression).toContain("attribute_exists(PK)");
  });

  it("persists every quiz attempt and returns only the Student's own answers and score", async () => {
    const send = vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce({});
    const created = await handleSubmissionsRoute({ method: "POST", path: "/api/v1/quizzes/attempts", claims, account: student, documentClient: { send }, body: { quizId: "html-css-quiz", idempotencyKey: "attempt-key-0001", answers: { q00: 0, q01: 0, q02: 0 } } });
    expect(created.statusCode).toBe(201);
    const responseData = body(created).data;
    expect(responseData).toMatchObject({ quizId: "html-css-quiz", answers: { q00: 0, q01: 0, q02: 0 }, grade: { earned: 1, possible: 3 }, xpAwarded: 13 });
    expect(responseData).not.toHaveProperty("results");
    expect(JSON.stringify(responseData)).not.toMatch(/explanation|correctAnswer|answerKey/i);
    const writes = send.mock.calls.find(([command]) => command.input.TransactItems)?.[0].input.TransactItems;
    expect(writes).toHaveLength(3);
    expect(writes[0].Put.Item).toMatchObject({ entityType: "QUIZ_ATTEMPT", idempotencyKey: "attempt-key-0001", SK: "QUIZATTEMPT#attempt-key-0001", userPK: `USER#${claims.sub}`, answers: { q00: 0, q01: 0, q02: 0 } });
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

  it("returns a prior quiz attempt on idempotent replay without issuing another XP transaction", async () => {
    const existing = { PK: `STUDENT#${claims.sub}`, SK: "QUIZATTEMPT#same-attempt-0001", id: "attempt-original", quizId: "html-css-quiz", answers: { q00: 0, q01: 0, q02: 0 }, grade: { earned: 1, possible: 3 }, xpAwarded: 13, results: [{ questionId: "q00", correct: true }] };
    const send = vi.fn().mockResolvedValueOnce({ Item: existing });
    const replay = await handleSubmissionsRoute({ method: "POST", path: "/api/v1/quizzes/attempts", claims, account: student, documentClient: { send }, body: { quizId: "html-css-quiz", idempotencyKey: "same-attempt-0001", answers: { q00: 0, q01: 0, q02: 0 } } });
    expect(replay.statusCode).toBe(200);
    expect(body(replay).data).toMatchObject({ id: "attempt-original", alreadySubmitted: true, xpAwarded: 0 });
    expect(body(replay).data).not.toHaveProperty("results");
    expect(send).toHaveBeenCalledTimes(1);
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

  it("lets Admin review feedback with an immutable audit event and keeps internal notes private", async () => {
    const record = { PK: "FEEDBACK", SK: "ITEM#2026-12-02T00:00:00.000Z#feedback-1", id: "feedback-1", status: "New", statusHistory: [], internalNotes: [] };
    const send = vi.fn().mockResolvedValueOnce({ Items: [record] }).mockResolvedValueOnce({});
    const response = await handleFeedbackRoute({ method: "PATCH", path: "/api/v1/feedback/feedback-1", claims: { sub: "admin-1" }, account: { role: "Admin", cognitoSub: "admin-1" }, documentClient: { send }, body: { status: "In Review", note: "Investigating privately" } });
    expect(response.statusCode).toBe(200);
    const tx = send.mock.calls[1][0].input.TransactItems;
    expect(tx[0].Update.ExpressionAttributeValues[":status"]).toBe("In Review");
    expect(tx[0].Update.ExpressionAttributeValues[":notes"]).toEqual([expect.objectContaining({ note: "Investigating privately", createdBy: "admin-1" })]);
    expect(tx[1].Put.Item).toMatchObject({ action: "feedback.updated", target: { feedbackId: "feedback-1" } });
    const denied = await handleFeedbackRoute({ method: "PATCH", path: "/api/v1/feedback/feedback-1", claims, account: student, documentClient: { send: vi.fn() }, body: { status: "Closed" } });
    expect(denied.statusCode).toBe(403);
  });

  it("accepts public feedback without a Cognito session", async () => {
    const send = vi.fn().mockResolvedValueOnce({});
    const handler = createHandler({ client: { send } });
    const response = await handler({ rawPath: "/api/v1/feedback", requestContext: { http: { method: "POST" } }, body: JSON.stringify({ category: "Bug Report", subject: "Public form", description: "A visitor report", route: "/" }) });
    expect(response.statusCode).toBe(201);
    expect(send.mock.calls[0][0].input.Item).toMatchObject({ userSub: null, role: "Unauthenticated", subject: "Public form", description: "A visitor report" });
  });

  it("writes immutable Admin audit events and never exposes Gemini credentials in mock mode", async () => {
    const auditSend = vi.fn().mockResolvedValueOnce({});
    const event = await recordAdminAudit({ send: auditSend }, { adminSub: "admin-1", action: "account.role.changed", target: { userSub: claims.sub }, changes: { role: "Teacher" } });
    expect(event.PK).toBe("ADMIN#admin-1");
    expect(event.SK).toMatch(/^EVENT#/);
    expect(auditSend.mock.calls[0][0].input.ConditionExpression).toContain("attribute_not_exists(PK)");
    const previous = process.env.GEMINI_API_KEY; delete process.env.GEMINI_API_KEY;
    const mock = await handleMejinRoute({ method: "POST", path: "/api/v1/mejin/chat", claims, account: student, body: { messages: [{ role: "user", content: "Help me with JavaScript" }] } });
    expect(mock.statusCode).toBe(200);
    expect(body(mock).data).toMatchObject({ mode: "mock" });
    expect(JSON.stringify(body(mock))).not.toContain("GEMINI_API_KEY");
    const denied = await handleMejinRoute({ method: "POST", path: "/api/v1/mejin/chat", claims: { sub: "admin-1" }, account: { role: "Admin", cognitoSub: "admin-1" }, body: { messages: [{ role: "user", content: "Hi" }] } });
    expect(denied.statusCode).toBe(403);
    const provider = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Let's reason through it." }] } }] }) });
    vi.stubGlobal("fetch", provider); process.env.GEMINI_API_KEY = "private-provider-key";
    try {
      const live = await handleMejinRoute({ method: "POST", path: "/api/v1/mejin/chat", claims, account: student, body: { messages: [{ role: "user", content: "Explain a loop" }] } });
      expect(live.statusCode).toBe(200);
      expect(provider.mock.calls[0][0]).not.toContain("private-provider-key");
      expect(provider.mock.calls[0][0]).not.toContain("?key=");
      expect(provider.mock.calls[0][1].headers["x-goog-api-key"]).toBe("private-provider-key");
      expect(provider.mock.calls[0][1].headers.authorization).toBeUndefined();
      expect(JSON.stringify(body(live))).not.toContain("private-provider-key");
    } finally {
      vi.unstubAllGlobals();
      if (previous === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previous;
    }
  });
});
