import { randomUUID } from "node:crypto";
import { GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse } from "../lib/response.js";
import { ValidationError } from "../lib/validation.js";
import { accountsTable, clean, fail, isConflict, recordsTable, ownerGuard, timestamp } from "./shared.js";
import { quizzes as curriculumQuizzes } from "../data/learningData.js";
import { decodeCursor, encodeCursor, queryPage } from "../lib/dynamo.js";
import { quizQuestions as trustedQuizKeys } from "../data/curriculumAnswerKeys.js";
import { createNotificationRecord } from "./notificationRecords.js";

const assignmentKey = (id) => ({ PK: `ASSIGNMENT#${id}`, SK: "META" });
const DEFAULT_ASSIGNMENT_TIMEZONE_OFFSET = "+07:00";
const norm = (value) => typeof value === "string" ? value.trim().toLowerCase() : JSON.stringify(value);
const isOpenEnded = (type) => ["essay", "open-ended", "short answer", "short-answer"].includes(String(type || "").trim().toLowerCase());

export function parseAssignmentDate(value, timezoneOffset = process.env.ASSIGNMENT_TIMEZONE_OFFSET || DEFAULT_ASSIGNMENT_TIMEZONE_OFFSET) {
  if (typeof value !== "string" || !value.trim()) return Number.NaN;
  const dateValue = value.trim();
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(dateValue)) return Date.parse(dateValue);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/.test(dateValue)) {
    return Date.parse(`${dateValue}${timezoneOffset}`);
  }
  return Date.parse(dateValue);
}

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
function studentSubmissionView(submission) {
  if (!submission) return null;
  const { results: _results, ...autoGrade } = submission.autoGrade ?? {};
  const { PK: _pk, SK: _sk, userPK: _userPK, userSK: _userSK, entityType: _type, ...safe } = submission;
  return { ...safe, ...(submission.autoGrade ? { autoGrade } : {}) };
}
function studentHistoryView(event) {
  if (!event || typeof event !== "object") return null;
  if (!event.autoGrade || typeof event.autoGrade !== "object") return event;
  const { results: _results, ...autoGrade } = event.autoGrade;
  return { ...event, autoGrade };
}
function immutableGradeEvent(assignmentId, studentSub, grade, actorSub, type) {
  const now = timestamp(); const eventId = randomUUID();
  return { PK: `ASSIGNMENT#${assignmentId}`, SK: `GRADE#${studentSub}#${now}#${eventId}`, entityType: "GRADE_EVENT", assignmentId, studentSub, grade, actorSub, type, createdAt: now };
}

async function submitAssignment({ documentClient, assignment, assignmentId, claims, body }) {
  const value = clean(body); const allowed = new Set(assignment.questions.map((q) => q.questionId));
  if (!value.answers || typeof value.answers !== "object" || Array.isArray(value.answers)) throw new ValidationError("answers must be an object keyed by question ID.", "answers");
  if (Object.keys(value.answers).some((id) => !allowed.has(id))) throw new ValidationError("Submission contains a question that is not part of this assignment.");
  for (const question of assignment.questions) {
    const answer = value.answers[question.questionId];
    if (typeof answer !== "string" || !answer.trim()) throw new ValidationError("Answer every question before submitting.", "answers");
    const options = question.options ?? question.choices ?? [];
    if (["multiple-choice", "multiple choice"].includes(String(question.type).toLowerCase()) && options.length && !options.includes(answer)) throw new ValidationError("Choose one of the available options for each multiple-choice question.", "answers");
    if (["true-false", "true / false"].includes(String(question.type).toLowerCase()) && !["true", "false"].includes(answer.trim().toLowerCase())) throw new ValidationError("Choose True or False for each true/false question.", "answers");
  }
  const graded = autoGrade(assignment.questions, value.answers); const now = timestamp();
  const submissionKey = { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION#${claims.sub}` };
  const existing = (await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: submissionKey, ConsistentRead: true }))).Item;
  if (existing && existing.status !== "in_progress") return fail("CONFLICT", "This assignment has already been submitted.", 409);
  const submissionId = existing?.id || randomUUID();
  const submission = { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION#${claims.sub}`, entityType: "ASSIGNMENT_SUBMISSION", id: submissionId, assignmentId, studentSub: claims.sub, answers: value.answers,
    userPK: `USER#${claims.sub}`, userSK: `SUBMISSION#${now}#${assignmentId}`, autoGrade: graded, grade: graded.needsReview ? null : { earned: graded.earned, possible: graded.possible }, status: graded.needsReview ? "submitted" : "graded", submittedAt: now, updatedAt: now };
  const history = { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION_HISTORY#${claims.sub}#${now}#${submissionId}`, entityType: "SUBMISSION_HISTORY", submissionId, studentSub: claims.sub, event: "submitted", autoGrade: graded, createdAt: now };
  const notification = createNotificationRecord({ recipientSub: assignment.ownerSub, recipientRole: "Teacher", type: "submitted", title: { en: "Assignment submitted", vi: "Học sinh đã nộp bài" }, body: { en: `A Student submitted ${assignment.title}.`, vi: `Học sinh đã nộp bài ${assignment.title}.` }, route: `/assignments/${assignmentId}/submissions`, entityId: submissionId, action: "review-submission", now });
  await documentClient.send(new TransactWriteCommand({ TransactItems: [
    existing
      ? { Update: { TableName: recordsTable(), Key: submissionKey, UpdateExpression: "SET answers = :answers, autoGrade = :autoGrade, #grade = :grade, #status = :status, submittedAt = :now, updatedAt = :now", ConditionExpression: "#status = :inProgress", ExpressionAttributeNames: { "#grade": "grade", "#status": "status" }, ExpressionAttributeValues: { ":answers": value.answers, ":autoGrade": graded, ":grade": graded.needsReview ? null : { earned: graded.earned, possible: graded.possible }, ":status": graded.needsReview ? "submitted" : "graded", ":inProgress": "in_progress", ":now": now } } }
      : { Put: { TableName: recordsTable(), Item: submission, ConditionExpression: "attribute_not_exists(PK)" } },
    { Put: { TableName: recordsTable(), Item: history, ConditionExpression: "attribute_not_exists(PK)" } },
    { Put: { TableName: recordsTable(), Item: notification, ConditionExpression: "attribute_not_exists(PK)" } },
    { Update: { TableName: process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts", Key: { PK: `ACCOUNT#${claims.sub}`, SK: "PROFILE" }, UpdateExpression: "ADD assignmentSubmissionCount :one", ConditionExpression: "#role = :student AND #status = :active", ExpressionAttributeNames: { "#role": "role", "#status": "status" }, ExpressionAttributeValues: { ":one": 1, ":student": "Student", ":active": "active" } } },
  ] }));
  return successResponse(studentSubmissionView(submission), { statusCode: 201 });
}

async function saveAssignmentDraft({ documentClient, assignment, assignmentId, claims, body }) {
  const value = clean(body);
  if (!value.answers || typeof value.answers !== "object" || Array.isArray(value.answers)) throw new ValidationError("answers must be an object keyed by question ID.", "answers");
  const validIds = new Set(assignment.questions.map((question) => question.questionId));
  if (Object.keys(value.answers).some((questionId) => !validIds.has(questionId))) throw new ValidationError("Draft contains a question that is not part of this assignment.", "answers");
  const answers = Object.fromEntries(Object.entries(value.answers).map(([questionId, answer]) => [questionId, typeof answer === "string" ? answer.slice(0, 5000) : ""]));
  for (const question of assignment.questions) {
    const answer = answers[question.questionId];
    const options = question.options ?? question.choices ?? [];
    if (answer && ["multiple-choice", "multiple choice"].includes(String(question.type).toLowerCase()) && options.length && !options.includes(answer)) throw new ValidationError("Draft contains an unavailable multiple-choice option.", "answers");
  }
  const key = { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION#${claims.sub}` };
  const current = (await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: key, ConsistentRead: true }))).Item;
  if (current && !["draft", "in_progress"].includes(current.status)) return fail("CONFLICT", "This assignment has already been submitted, graded, or locked and can no longer be edited.", 409);
  const now = timestamp(); const submissionId = current?.id || randomUUID();
  if (current) {
    try {
      await documentClient.send(new UpdateCommand({ TableName: recordsTable(), Key: key, UpdateExpression: "SET answers = :answers, #status = :inProgress, updatedAt = :now", ConditionExpression: "#status IN (:draft, :inProgress)", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":answers": answers, ":now": now, ":draft": "draft", ":inProgress": "in_progress" } }));
    } catch (error) {
      if (!isConflict(error)) throw error;
      const latest = (await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: key, ConsistentRead: true }))).Item;
      if (!latest || !["draft", "in_progress"].includes(latest.status)) return fail("CONFLICT", "This assignment was submitted or locked while you were editing it.", 409);
      return successResponse({ id: latest.id, assignmentId, studentSub: claims.sub, answers: latest.answers || {}, status: latest.status, startedAt: latest.startedAt || null, updatedAt: latest.updatedAt || null });
    }
    return successResponse({ id: submissionId, assignmentId, studentSub: claims.sub, answers, status: "in_progress", updatedAt: now });
  }
  const item = { ...key, entityType: "ASSIGNMENT_SUBMISSION", id: submissionId, assignmentId, studentSub: claims.sub, answers, status: "in_progress", autoGrade: null, grade: null, submittedAt: null, startedAt: now, updatedAt: now, userPK: `USER#${claims.sub}`, userSK: `SUBMISSION#${now}#${assignmentId}` };
  try {
    await documentClient.send(new PutCommand({ TableName: recordsTable(), Item: item, ConditionExpression: "attribute_not_exists(PK)" }));
  } catch (error) {
    if (!isConflict(error)) throw error;
    const latest = (await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: key, ConsistentRead: true }))).Item;
    if (latest && ["draft", "in_progress"].includes(latest.status)) return successResponse({ id: latest.id, assignmentId, studentSub: claims.sub, answers: latest.answers || {}, status: latest.status, startedAt: latest.startedAt || null, updatedAt: latest.updatedAt || null });
    return fail("CONFLICT", "This assignment has already been submitted, graded, or locked.", 409);
  }
  return successResponse({ id: submissionId, assignmentId, studentSub: claims.sub, answers, status: "in_progress", startedAt: now, updatedAt: now }, { statusCode: 201 });
}

async function gradeSubmission({ documentClient, assignment, assignmentId, studentSub, claims, account, body }) {
  ownerGuard(account, assignment);
  const key = { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION#${studentSub}` };
  const current = (await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: key, ConsistentRead: true }))).Item;
  if (!current) return fail("NOT_FOUND", "Submission not found.", 404);
  if (!["submitted", "graded"].includes(current.status) || !current.autoGrade) return fail("CONFLICT", "Only submitted work can be graded.", 409);
  const value = clean(body);
  if (Object.keys(value).some((field) => !["earned", "feedback", "questionGrades"].includes(field))) throw new ValidationError("Unsupported grading field.");
  if (typeof value.feedback !== "string" || value.feedback.length > 5000) throw new ValidationError("feedback must be a string up to 5,000 characters.", "feedback");
  const openEnded = new Set(assignment.questions.filter((question) => isOpenEnded(question.type)).map((question) => question.questionId));
  let earned;
  let questionGrades = {};
  const hasQuestionGrades = value.questionGrades && typeof value.questionGrades === "object" && !Array.isArray(value.questionGrades) && Object.keys(value.questionGrades).length > 0;
  if (hasQuestionGrades) {
    const unknown = Object.keys(value.questionGrades).find((questionId) => !openEnded.has(questionId));
    if (unknown) throw new ValidationError("Only open-ended question items can receive manual question grades.");
    for (const [questionId, inputGrade] of Object.entries(value.questionGrades)) {
      const question = assignment.questions.find((item) => item.questionId === questionId);
      const score = typeof inputGrade === "number" ? inputGrade : inputGrade?.score;
      const questionFeedback = typeof inputGrade === "object" && inputGrade !== null ? inputGrade.feedback : "";
      if (!Number.isFinite(score) || score < 0 || score > (question.points ?? 1)) throw new ValidationError(`Manual score for ${questionId} is outside its allowed range.`);
      if (typeof questionFeedback !== "string" || questionFeedback.length > 2000) throw new ValidationError(`Feedback for ${questionId} must be a string up to 2,000 characters.`);
      questionGrades[questionId] = { score, feedback: questionFeedback.trim() };
    }
    if (!Object.keys(questionGrades).length || Object.keys(questionGrades).length !== openEnded.size) throw new ValidationError("Every open-ended question must receive a manual grade.");
    earned = current.autoGrade.earned + Object.values(questionGrades).reduce((sum, grade) => sum + grade.score, 0);
  } else {
    if (current.autoGrade.needsReview) {
      if (!Number.isFinite(value.earned) || value.earned < current.autoGrade.earned || value.earned > current.autoGrade.possible) throw new ValidationError("earned must be between the auto-graded score and the assignment's total points.", "earned");
      earned = value.earned;
    } else {
      earned = current.grade?.earned ?? current.autoGrade.earned;
      if (value.earned !== undefined && value.earned !== earned) throw new ValidationError("Objective scores are calculated automatically and cannot be overridden here.", "earned");
    }
  }
  const grade = { earned, possible: current.autoGrade.possible, feedback: value.feedback, questionGrades, gradedBy: claims.sub, gradedAt: timestamp(), override: true };
  const event = immutableGradeEvent(assignmentId, studentSub, grade, claims.sub, "manual_override");
  const history = { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION_HISTORY#${studentSub}#${event.createdAt}#${randomUUID()}`, entityType: "SUBMISSION_HISTORY", studentSub, event: "manual_grade", grade, createdAt: event.createdAt };
  const notification = createNotificationRecord({ recipientSub: studentSub, recipientRole: "Student", type: "graded", title: { en: "Assignment graded", vi: "Bài tập đã được chấm" }, body: { en: `${assignment.title} has been graded.`, vi: `Bài tập ${assignment.title} đã được chấm.` }, route: `/assignments/${assignmentId}`, entityId: assignmentId, action: "view-grade", now: event.createdAt });
  await documentClient.send(new TransactWriteCommand({ TransactItems: [
    { Update: { TableName: recordsTable(), Key: key, UpdateExpression: "SET #grade = :grade, #status = :graded, updatedAt = :now", ConditionExpression: "#status IN (:submitted, :graded) AND updatedAt = :previous", ExpressionAttributeNames: { "#grade": "grade", "#status": "status" }, ExpressionAttributeValues: { ":grade": grade, ":graded": "graded", ":submitted": "submitted", ":previous": current.updatedAt, ":now": event.createdAt } } },
    { Put: { TableName: recordsTable(), Item: event, ConditionExpression: "attribute_not_exists(PK)" } },
    { Put: { TableName: recordsTable(), Item: history, ConditionExpression: "attribute_not_exists(PK)" } },
    { Put: { TableName: recordsTable(), Item: notification, ConditionExpression: "attribute_not_exists(PK)" } },
  ] }));
  return successResponse({ studentSub, grade, status: "graded" });
}

export async function handleSubmissionsRoute({ method, path, claims, account, documentClient, body, query = {} }) {
  if (!path?.startsWith("/api/v1/assignments/") && !path?.startsWith("/api/v1/quizzes/attempts")) return null;
  try {
    const submissionRoute = path.match(/^\/api\/v1\/assignments\/([^/]+)\/submissions(?:\/([^/]+)(?:\/(grade|history))?)?$/);
    const draftRoute = path.match(/^\/api\/v1\/assignments\/([^/]+)\/submissions\/draft$/);
    if (draftRoute && method === "PUT") {
      requireRole(account, ["Student"]);
      const assignmentId = decodeURIComponent(draftRoute[1]); const assignment = await getAssignment(documentClient, assignmentId);
      if (!assignment) return fail("NOT_FOUND", "Assignment not found.", 404);
      if (assignment.status !== "published") return fail("CONFLICT", "This assignment is closed or locked and can no longer be started or edited.", 409);
      if (!await verifyStudentAssignment(documentClient, assignment, claims.sub)) return fail("FORBIDDEN", "This assignment is not available to you.", 403);
      if (assignment.opensAt && parseAssignmentDate(assignment.opensAt) > Date.now()) return fail("CONFLICT", "This assignment is not open yet.", 409);
      if (!assignment.allowLateSubmissions && assignment.dueAt && parseAssignmentDate(assignment.dueAt) < Date.now()) return fail("CONFLICT", "The assignment deadline has passed.", 409);
      return await saveAssignmentDraft({ documentClient, assignment, assignmentId, claims, body });
    }
    if (submissionRoute) {
      const assignmentId = decodeURIComponent(submissionRoute[1]); const studentSub = submissionRoute[2];
      const assignment = await getAssignment(documentClient, assignmentId);
      if (!assignment) return fail("NOT_FOUND", "Assignment not found.", 404);
      if (method === "POST" && !studentSub) {
        requireRole(account, ["Student"]);
        if (!await verifyStudentAssignment(documentClient, assignment, claims.sub)) return fail("FORBIDDEN", "This assignment is not available to you.", 403);
        if (assignment.opensAt && parseAssignmentDate(assignment.opensAt) > Date.now()) return fail("CONFLICT", "This assignment is not open yet.", 409);
        if (!assignment.allowLateSubmissions && assignment.dueAt && parseAssignmentDate(assignment.dueAt) < Date.now()) return fail("CONFLICT", "The assignment deadline has passed.", 409);
        return await submitAssignment({ documentClient, assignment, assignmentId, claims, body });
      }
      if (method === "GET" && !studentSub) {
        ownerGuard(account, assignment);
        const page = await queryPage(documentClient, { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `ASSIGNMENT#${assignmentId}`, ":prefix": "SUBMISSION#" } }, { limit: query.limit, cursor: query.cursor });
        const enriched = await Promise.all(page.items.map(async (submission) => {
          const profile = (await documentClient.send(new GetCommand({ TableName: accountsTable(), Key: { PK: `ACCOUNT#${submission.studentSub}`, SK: "PROFILE" }, ConsistentRead: true }))).Item ?? {};
          return { ...submission, studentName: profile.displayName || "Student", studentEmail: profile.email || submission.studentSub, studentProfile: { name: profile.displayName || "Student", studentId: profile.studentId || "", enrollmentYear: profile.enrollmentYear || "", learningFocus: profile.learningFocus || "" } };
        }));
        return successResponse(enriched, { meta: { nextCursor: page.nextCursor ?? null } });
      }
      if (method === "GET" && studentSub) {
        const targetSub = decodeURIComponent(studentSub);
        const suffix = path.endsWith("/history") ? "history" : null;
        const isStudentSelf = account.role === "Student" && targetSub === claims.sub;
        if (!isStudentSelf) ownerGuard(account, assignment);
        const member = isStudentSelf ? await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `CLASSROOM#${assignment.classroomId}`, SK: `MEMBER#${claims.sub}` }, ConsistentRead: true })) : null;
        if (isStudentSelf && !member?.Item) return fail("FORBIDDEN", "You are not enrolled in this classroom.", 403);
        if (suffix === "history") {
          const limit = Math.min(100, Math.max(2, Number.parseInt(query.limit, 10) || 25));
          const cursor = query.cursor ? decodeCursor(query.cursor) : {};
          const base = { TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ScanIndexForward: true, Limit: limit };
          const [history, grades] = await Promise.all([
            cursor.historyDone ? Promise.resolve({ Items: [], LastEvaluatedKey: undefined }) : documentClient.send(new QueryCommand({ ...base, Limit: Math.ceil(limit / 2), ExpressionAttributeValues: { ":pk": `ASSIGNMENT#${assignmentId}`, ":prefix": `SUBMISSION_HISTORY#${targetSub}#` }, ...(cursor.historyKey ? { ExclusiveStartKey: cursor.historyKey } : {}) })),
            cursor.gradesDone ? Promise.resolve({ Items: [], LastEvaluatedKey: undefined }) : documentClient.send(new QueryCommand({ ...base, Limit: Math.floor(limit / 2), ExpressionAttributeValues: { ":pk": `ASSIGNMENT#${assignmentId}`, ":prefix": `GRADE#${targetSub}#` }, ...(cursor.gradesKey ? { ExclusiveStartKey: cursor.gradesKey } : {}) })),
          ]);
          const events = [...(Array.isArray(history.Items) ? history.Items : []), ...(Array.isArray(grades.Items) ? grades.Items : [])]
            .filter((event) => event && typeof event === "object")
            .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
          const historyDone = cursor.historyDone === true || !history.LastEvaluatedKey;
          const gradesDone = cursor.gradesDone === true || !grades.LastEvaluatedKey;
          const nextCursor = !historyDone || !gradesDone
            ? encodeCursor({ historyDone, gradesDone, ...(history.LastEvaluatedKey ? { historyKey: history.LastEvaluatedKey } : cursor.historyKey ? { historyKey: cursor.historyKey } : {}), ...(grades.LastEvaluatedKey ? { gradesKey: grades.LastEvaluatedKey } : cursor.gradesKey ? { gradesKey: cursor.gradesKey } : {}) })
            : null;
          return successResponse(isStudentSelf ? events.map(studentHistoryView).filter(Boolean) : events, { meta: { nextCursor } });
        }
        const submission = (await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `ASSIGNMENT#${assignmentId}`, SK: `SUBMISSION#${targetSub}` }, ConsistentRead: true }))).Item;
        if (!submission) return fail("NOT_FOUND", "Submission not found.", 404);
        return successResponse(isStudentSelf ? studentSubmissionView(submission) : submission);
      }
      if (method === "PATCH" && studentSub && path.endsWith("/grade")) return await gradeSubmission({ documentClient, assignment, assignmentId, studentSub: decodeURIComponent(studentSub), claims, account, body });
    }
    if (path === "/api/v1/quizzes/attempts" && method === "POST") {
      requireRole(account, ["Student"]); const value = clean(body);
      if (typeof value.quizId !== "string" || !value.quizId.trim() || typeof value.idempotencyKey !== "string" || !/^[A-Za-z0-9._:-]{8,128}$/.test(value.idempotencyKey) || !value.answers || typeof value.answers !== "object" || Array.isArray(value.answers) || Object.keys(value).some((key) => !["quizId", "answers", "idempotencyKey"].includes(key))) throw new ValidationError("quizId, idempotencyKey and answers are required.");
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
      const questions = quiz.questions.map((question) => ({ questionId: question.id, type: "multiple-choice", answer: trustedQuizKeys[question.id]?.answer, explanation: trustedQuizKeys[question.id]?.explanation || "", points: 1 }));
      const attemptKey = { PK: `STUDENT#${claims.sub}`, SK: `QUIZATTEMPT#${value.idempotencyKey}` };
      const existingAttempt = await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: attemptKey, ConsistentRead: true }));
      if (existingAttempt.Item) {
        const { PK, SK, userPK, userSK, entityType, results: _privateResults, ...studentAttempt } = existingAttempt.Item;
        return successResponse({ ...studentAttempt, xpAwarded: 0, alreadySubmitted: true });
      }
      const graded = autoGrade(questions, value.answers); const now = timestamp(); const attemptId = randomUUID();
      const xpAwarded = Math.round((graded.earned / Math.max(graded.possible, 1)) * 40);
      const attempt = { ...attemptKey, userPK: `USER#${claims.sub}`, userSK: `QUIZATTEMPT#${now}#${attemptId}`, entityType: "QUIZ_ATTEMPT", id: attemptId, idempotencyKey: value.idempotencyKey, quizId: value.quizId, quizTitle: quiz.title, answers: value.answers, grade: { earned: graded.earned, possible: graded.possible }, results: graded.results, status: "graded", createdAt: now, xpAwarded };
      const activity = { PK: `STUDENT#${claims.sub}`, SK: `QUIZ_ACTIVITY#${now}#${attemptId}`, userPK: `USER#${claims.sub}`, userSK: `ACTIVITY#${now}#${attemptId}`, entityType: "ACTIVITY", activityId: attemptId, type: "QUIZ_COMPLETED", quizId: value.quizId, quizTitle: quiz.title, score: graded.earned, total: graded.possible, xp: xpAwarded, createdAt: now };
      try { await documentClient.send(new TransactWriteCommand({ TransactItems: [
        { Put: { TableName: recordsTable(), Item: attempt, ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)" } },
        { Update: { TableName: process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts", Key: { PK: `ACCOUNT#${claims.sub}`, SK: "PROFILE" }, UpdateExpression: "ADD xp :xp", ConditionExpression: "attribute_exists(PK)", ExpressionAttributeValues: { ":xp": xpAwarded } } },
        { Put: { TableName: recordsTable(), Item: activity, ConditionExpression: "attribute_not_exists(PK)" } },
      ] })); } catch (error) {
        if (!isConflict(error)) throw error;
        const replay = await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: attemptKey, ConsistentRead: true }));
        if (!replay.Item) throw error;
        const { PK, SK, userPK, userSK, entityType, results: _privateResults, ...studentAttempt } = replay.Item;
        return successResponse({ ...studentAttempt, xpAwarded: 0, alreadySubmitted: true });
      }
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
