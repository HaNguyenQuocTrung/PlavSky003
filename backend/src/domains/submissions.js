import { randomUUID } from "node:crypto";
import { GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse } from "../lib/response.js";
import { ValidationError } from "../lib/validation.js";
import { clean, fail, isConflict, recordsTable, ownerGuard, timestamp } from "./shared.js";
import { quizzes as curriculumQuizzes } from "../data/learningData.js";
import { queryPage } from "../lib/dynamo.js";

const assignmentKey = (id) => ({ PK: `ASSIGNMENT#${id}`, SK: "META" });
const norm = (value) => typeof value === "string" ? value.trim().toLowerCase() : JSON.stringify(value);
const isOpenEnded = (type) => ["essay", "open-ended", "short answer", "short-answer"].includes(String(type || "").trim().toLowerCase());
function autoGrade(questions, answers) {
  let earned = 0; let possible = 0; const results = [];
  for (const question of questions) {
    const points = Number.isFinite(question.points) ? question.points : 1; possible += points;
    const answer = answers[question.questionId ?? question.id]; const objective = !isOpenEnded(question.type);
    if (!objective) { results.push({ questionId: question.questionId, pointsPossible: points, pointsEarned: null, status: "needs_review" }); continue; }
    const correct = norm(answer) === norm(question.answer); const score = correct ? points : 0; earned += score;
    results.push({ questionId: question.questionId, pointsPossible: points, pointsEarned: score, correct });
  }
  return { earned, possible, results, needsReview: results.some((item) => item.status === "needs_review") };
}
async function getAssignment(client, id) { return (await client.send(new GetCommand({ TableName: recordsTable(), Key: assignmentKey(id), ConsistentRead: true }))).Item; }
async function verifyStudentAssignment(client, assignment, sub) {
  const result = await client.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `CLASSROOM#${assignment.classroomId}`, SK: `MEMBER#${sub}` }, ConsistentRead: true }));
  return Boolean(result.Item && assignment.status === "published");
}
function immutableGradeEvent(assignmentId, studentSub, grade, actorSub, type) {
  const now = timestamp(); const eventId = randomUUID();
  return { PK: `ASSIGNMENT#${assignmentId}`, SK: `GRADE#${studentSub}#${now}#${eventId}`, entityType: "GRADE_EVENT", assignmentId, studentSub, grade, actorSub, type, createdAt: now };
}

async function submitAssignment({ documentClient, assignment, assignmentId, claims, body }) {
  const value = clean(body); const allowed = new Set(assignment.questions.map((q) => q.questionId));
  if (!value.answers || typeof value.answers !== "object" || Array.isArray(value.answers)) throw new ValidationError("answers must be an object keyed by question ID.", "answers");
  if (Object.keys(value.answers).some((id) => !allowed.has(id))) throw new ValidationError("Submission contains a question that is not part of this assignment.");
  const graded = autoGrade(assignment.questions, value.answers); const now = timestamp(); const submissionId = randomUUID();
  const submission = { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION#${claims.sub}`, entityType: "ASSIGNMENT_SUBMISSION", id: submissionId, assignmentId, studentSub: claims.sub, answers: value.answers,
    userPK: `USER#${claims.sub}`, userSK: `SUBMISSION#${now}#${assignmentId}`, autoGrade: graded, grade: graded.needsReview ? null : { earned: graded.earned, possible: graded.possible }, status: graded.needsReview ? "submitted" : "graded", submittedAt: now, updatedAt: now };
  const history = { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION_HISTORY#${claims.sub}#${now}#${submissionId}`, entityType: "SUBMISSION_HISTORY", submissionId, studentSub: claims.sub, event: "submitted", autoGrade: graded, createdAt: now };
  await documentClient.send(new TransactWriteCommand({ TransactItems: [
    { Put: { TableName: recordsTable(), Item: submission, ConditionExpression: "attribute_not_exists(PK)" } },
    { Put: { TableName: recordsTable(), Item: history, ConditionExpression: "attribute_not_exists(PK)" } },
    { Update: { TableName: process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts", Key: { PK: `ACCOUNT#${claims.sub}`, SK: "PROFILE" }, UpdateExpression: "ADD assignmentSubmissionCount :one", ConditionExpression: "#role = :student AND #status = :active", ExpressionAttributeNames: { "#role": "role", "#status": "status" }, ExpressionAttributeValues: { ":one": 1, ":student": "Student", ":active": "active" } } },
  ] }));
  return successResponse({ ...submission, answers: undefined }, { statusCode: 201 });
}

async function gradeSubmission({ documentClient, assignment, assignmentId, studentSub, claims, account, body }) {
  ownerGuard(account, assignment);
  const key = { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION#${studentSub}` };
  const current = (await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: key, ConsistentRead: true }))).Item;
  if (!current) return fail("NOT_FOUND", "Submission not found.", 404);
  const value = clean(body);
  if (Object.keys(value).some((field) => !["earned", "feedback", "questionGrades"].includes(field))) throw new ValidationError("Unsupported grading field.");
  if (typeof value.feedback !== "string" || value.feedback.length > 5000) throw new ValidationError("feedback must be a string up to 5,000 characters.", "feedback");
  const openEnded = new Set(assignment.questions.filter((question) => isOpenEnded(question.type)).map((question) => question.questionId));
  let earned;
  let questionGrades = {};
  if (value.questionGrades && typeof value.questionGrades === "object" && !Array.isArray(value.questionGrades)) {
    const unknown = Object.keys(value.questionGrades).find((questionId) => !openEnded.has(questionId));
    if (unknown) throw new ValidationError("Only open-ended question items can receive manual question grades.");
    for (const [questionId, score] of Object.entries(value.questionGrades)) {
      const question = assignment.questions.find((item) => item.questionId === questionId);
      if (!Number.isFinite(score) || score < 0 || score > (question.points ?? 1)) throw new ValidationError(`Manual score for ${questionId} is outside its allowed range.`);
      questionGrades[questionId] = score;
    }
    if (!Object.keys(questionGrades).length || Object.keys(questionGrades).length !== openEnded.size) throw new ValidationError("Every open-ended question must receive a manual grade.");
    earned = current.autoGrade.earned + Object.values(questionGrades).reduce((sum, score) => sum + score, 0);
  } else {
    if (!current.autoGrade.needsReview) throw new ValidationError("Manual overrides are reserved for submissions containing open-ended questions.");
    if (!Number.isFinite(value.earned) || value.earned < current.autoGrade.earned || value.earned > current.autoGrade.possible) throw new ValidationError("earned must be between the auto-graded score and the assignment's total points.", "earned");
    earned = value.earned;
  }
  const grade = { earned, possible: current.autoGrade.possible, feedback: value.feedback, questionGrades, gradedBy: claims.sub, gradedAt: timestamp(), override: true };
  const event = immutableGradeEvent(assignmentId, studentSub, grade, claims.sub, "manual_override");
  const history = { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION_HISTORY#${studentSub}#${event.createdAt}#${randomUUID()}`, entityType: "SUBMISSION_HISTORY", studentSub, event: "manual_grade", grade, createdAt: event.createdAt };
  await documentClient.send(new TransactWriteCommand({ TransactItems: [
    { Update: { TableName: recordsTable(), Key: key, UpdateExpression: "SET #grade = :grade, #status = :graded, updatedAt = :now", ConditionExpression: "attribute_exists(PK)", ExpressionAttributeNames: { "#grade": "grade", "#status": "status" }, ExpressionAttributeValues: { ":grade": grade, ":graded": "graded", ":now": event.createdAt } } },
    { Put: { TableName: recordsTable(), Item: event, ConditionExpression: "attribute_not_exists(PK)" } },
    { Put: { TableName: recordsTable(), Item: history, ConditionExpression: "attribute_not_exists(PK)" } },
  ] }));
  return successResponse({ studentSub, grade, status: "graded" });
}

export async function handleSubmissionsRoute({ method, path, claims, account, documentClient, body, query = {} }) {
  if (!path?.startsWith("/api/v1/assignments/") && !path?.startsWith("/api/v1/quizzes/attempts")) return null;
  try {
    const submissionRoute = path.match(/^\/api\/v1\/assignments\/([^/]+)\/submissions(?:\/([^/]+)(?:\/grade)?)?$/);
    if (submissionRoute) {
      const assignmentId = decodeURIComponent(submissionRoute[1]); const studentSub = submissionRoute[2];
      const assignment = await getAssignment(documentClient, assignmentId);
      if (!assignment) return fail("NOT_FOUND", "Assignment not found.", 404);
      if (method === "POST" && !studentSub) {
        requireRole(account, ["Student"]);
        if (!await verifyStudentAssignment(documentClient, assignment, claims.sub)) return fail("FORBIDDEN", "This assignment is not available to you.", 403);
        if (assignment.dueAt && Date.parse(assignment.dueAt) < Date.now()) return fail("CONFLICT", "The assignment deadline has passed.", 409);
        return await submitAssignment({ documentClient, assignment, assignmentId, claims, body });
      }
      if (method === "GET" && !studentSub) {
        ownerGuard(account, assignment);
        const result = await documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `ASSIGNMENT#${assignmentId}`, ":prefix": "SUBMISSION#" } }));
        return successResponse(result.Items ?? []);
      }
      if (method === "PATCH" && studentSub && path.endsWith("/grade")) return await gradeSubmission({ documentClient, assignment, assignmentId, studentSub: decodeURIComponent(studentSub), claims, account, body });
    }
    if (path === "/api/v1/quizzes/attempts" && method === "POST") {
      requireRole(account, ["Student"]); const value = clean(body);
      if (typeof value.quizId !== "string" || !value.quizId.trim() || !value.answers || typeof value.answers !== "object" || Array.isArray(value.answers) || Object.keys(value).some((key) => !["quizId", "answers"].includes(key))) throw new ValidationError("quizId and answers are required.");
      // The trusted curriculum bundle is deployed with the Lambda. Never accept a client-supplied answer key or question snapshot.
      const quiz = curriculumQuizzes.find((item) => item.id === value.quizId);
      if (!quiz) return fail("NOT_FOUND", "Published quiz not found.", 404);
      const allowedQuestionIds = new Set(quiz.questions.map((question) => question.id));
      if (Object.keys(value.answers).some((questionId) => !allowedQuestionIds.has(questionId))) throw new ValidationError("Attempt contains a question that is not part of this quiz.", "answers");
      if (Object.keys(value.answers).length !== quiz.questions.length) throw new ValidationError("Every quiz question must be answered before submission.", "answers");
      const invalidAnswer = Object.entries(value.answers).some(([questionId, answer]) => {
        const question = quiz.questions.find((item) => item.id === questionId);
        return !Number.isInteger(answer) || answer < 0 || answer >= question.choices.length;
      });
      if (invalidAnswer) throw new ValidationError("Each quiz answer must be a valid option index.", "answers");
      const questions = quiz.questions.map((question) => ({ questionId: question.id, type: "multiple-choice", answer: question.answer, explanation: question.explanation, points: 1 }));
      const graded = autoGrade(questions, value.answers); const now = timestamp(); const attemptId = randomUUID();
      const xpAwarded = Math.round((graded.earned / Math.max(graded.possible, 1)) * 40);
      const attempt = { PK: `STUDENT#${claims.sub}`, SK: `QUIZATTEMPT#${now}#${attemptId}`, userPK: `USER#${claims.sub}`, userSK: `QUIZATTEMPT#${now}#${attemptId}`, entityType: "QUIZ_ATTEMPT", id: attemptId, quizId: value.quizId, quizTitle: quiz.title, answers: value.answers, grade: { earned: graded.earned, possible: graded.possible }, results: graded.results, status: "graded", createdAt: now, xpAwarded };
      const activity = { PK: `STUDENT#${claims.sub}`, SK: `QUIZ_ACTIVITY#${now}#${attemptId}`, userPK: `USER#${claims.sub}`, userSK: `ACTIVITY#${now}#${attemptId}`, entityType: "ACTIVITY", activityId: attemptId, type: "QUIZ_COMPLETED", quizId: value.quizId, quizTitle: quiz.title, score: graded.earned, total: graded.possible, xp: xpAwarded, createdAt: now };
      await documentClient.send(new TransactWriteCommand({ TransactItems: [
        { Put: { TableName: recordsTable(), Item: attempt, ConditionExpression: "attribute_not_exists(PK)" } },
        { Update: { TableName: process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts", Key: { PK: `ACCOUNT#${claims.sub}`, SK: "PROFILE" }, UpdateExpression: "ADD xp :xp", ConditionExpression: "attribute_exists(PK)", ExpressionAttributeValues: { ":xp": xpAwarded } } },
        { Put: { TableName: recordsTable(), Item: activity, ConditionExpression: "attribute_not_exists(PK)" } },
      ] }));
      // A Student may see their submitted answers and score, never the server-side key or grading breakdown.
      const { PK, SK, userPK, userSK, entityType, results: _privateResults, ...studentAttempt } = attempt;
      return successResponse(studentAttempt, { statusCode: 201 });
    }
    if (path === "/api/v1/quizzes/attempts" && method === "GET") {
      requireRole(account, ["Student", "Admin"]);
      const studentSub = account.role === "Admin" && typeof query.studentSub === "string" ? query.studentSub : claims.sub;
      if (studentSub !== claims.sub && account.role !== "Admin") return fail("FORBIDDEN", "You can only view your own quiz attempts.", 403);
      const page = await queryPage(documentClient, { TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${studentSub}`, ":prefix": "QUIZATTEMPT#" }, ScanIndexForward: false }, { limit: query.limit, cursor: query.cursor });
      return successResponse(page.items.map(({ PK, SK, userPK, userSK, entityType, results: _privateResults, ...item }) => item), { meta: { nextCursor: page.nextCursor ?? null } });
    }
    return null;
  } catch (error) {
    if (error?.statusCode) return fail(error.code ?? "FORBIDDEN", error.message, error.statusCode);
    if (error?.code === "VALIDATION_ERROR") return fail(error.code, error.message, 400);
    if (isConflict(error)) return fail("CONFLICT", "A submission already exists or the resource changed.", 409);
    throw error;
  }
}
