import { DeleteCommand, GetCommand, QueryCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { paths, findPath } from "../data/learningData.js";
import { requireRole } from "../lib/auth.js";
import { successResponse, errorResponse } from "../lib/response.js";
import { queryPage } from "../lib/dynamo.js";
import { lessonChecks, practiceQuestions } from "../data/curriculumAnswerKeys.js";
import { evaluatePublishedCodeExercise } from "../lib/codeExercise.js";

const TABLE = () => process.env.RECORDS_TABLE ?? "PlavSkyRecords";
const ACCOUNTS = () => process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts";
const fail = (code, message, statusCode = 400) => errorResponse(code, message, { statusCode });
const isDuplicate = (error) => error?.name === "ConditionalCheckFailedException" || error?.name === "TransactionCanceledException";
function redactStudentLesson(value) {
  if (Array.isArray(value)) return value.map(redactStudentLesson);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !/^(answer.*|correct.*|iscorrect|expected.*|explanation.*|solution.*)$/i.test(key.replace(/[_-]/g, "")))
    .map(([key, child]) => [key, redactStudentLesson(child)]));
}
export const publicLesson = (lesson, role) => role === "Teacher" || role === "Admin" ? lesson : redactStudentLesson(lesson);
export const getLessonById = (lessonId) => paths
  .flatMap((learningPath) => learningPath.lessons.map((lesson) => ({ ...lesson, pathId: learningPath.id, pathTitle: learningPath.title })))
  .find((lesson) => lesson.id === lessonId);
const isPublishedExercise = (exerciseId) => {
  if (exerciseId === "practice:foundations") return true;
  const [pathId, lessonId, ...extra] = String(exerciseId || "").split(":");
  const lesson = getLessonById(lessonId);
  return !extra.length && Boolean(lesson && lesson.pathId === pathId);
};

export async function handleLearningRoute({ method, path, claims, account, documentClient, body, query = {} }) {
  if (!path?.startsWith("/api/v1/learning")) return null;
  try {
    if (path === "/api/v1/learning/paths" && method === "GET") {
      requireRole(account, ["Student", "Teacher", "Parent", "Admin"]);
      return successResponse(paths.map(({ id, title, domain, level, duration, color, description, lessons }) => ({ id, title, domain, level, duration, color, description, lessonCount: lessons.length })));
    }
    if (path.startsWith("/api/v1/learning/paths/") && method === "GET") {
      requireRole(account, ["Student", "Teacher", "Parent", "Admin"]);
      const pathId = decodeURIComponent(path.split("/").at(-1));
      const learningPath = findPath(pathId);
      if (!learningPath) return fail("NOT_FOUND", "Learning path not found.", 404);
      return successResponse({ ...learningPath, lessons: learningPath.lessons.map((lesson) => publicLesson(lesson, account.role)) });
    }
    if (path.startsWith("/api/v1/learning/lessons/") && method === "GET") {
      requireRole(account, ["Student", "Teacher", "Parent", "Admin"]);
      const lessonId = decodeURIComponent(path.split("/").at(-1));
      const lesson = getLessonById(lessonId);
      if (!lesson) return fail("NOT_FOUND", "Lesson not found.", 404);
      return successResponse(publicLesson(lesson, account.role));
    }

    const lessonCheckMatch = path.match(/^\/api\/v1\/learning\/lessons\/([^/]+)\/check$/);
    if (lessonCheckMatch && method === "POST") {
      requireRole(account, ["Student"]);
      const lessonId = decodeURIComponent(lessonCheckMatch[1]);
      const key = lessonChecks[lessonId];
      if (!key) return fail("NOT_FOUND", "Published lesson check not found.", 404);
      if (!Number.isInteger(body.selected) || body.selected < 0 || body.selected > 3) return fail("VALIDATION_ERROR", "selected must be a valid option index.");
      return successResponse({ correct: body.selected === key.answer, correctAnswer: key.answer, explanation: key.explanation, explanationVi: key.explanationVi || "" });
    }
    const practiceCheckMatch = path.match(/^\/api\/v1\/learning\/practice-questions\/([^/]+)\/check$/);
    if (practiceCheckMatch && method === "POST") {
      requireRole(account, ["Student"]);
      const questionId = decodeURIComponent(practiceCheckMatch[1]);
      const key = practiceQuestions[questionId];
      if (!key) return fail("NOT_FOUND", "Published practice question not found.", 404);
      if (!Number.isInteger(body.selected) || body.selected < 0 || body.selected > 3) return fail("VALIDATION_ERROR", "selected must be a valid option index.");
      return successResponse({ correct: body.selected === key.answer, correctAnswer: key.answer, explanation: key.explanation });
    }

    if (path === "/api/v1/learning/practice-exercises/check" && method === "POST") {
      requireRole(account, ["Student"]);
      const exerciseId = typeof body.exerciseId === "string" ? body.exerciseId.trim() : "";
      const language = typeof body.language === "string" ? body.language : "";
      const code = typeof body.code === "string" ? body.code : "";
      const html = typeof body.html === "string" ? body.html : "";
      const css = typeof body.css === "string" ? body.css : "";
      if (!isPublishedExercise(exerciseId)) return fail("NOT_FOUND", "Published practice exercise not found.", 404);
      if (code.length > 20000 || html.length > 20000 || css.length > 20000) return fail("VALIDATION_ERROR", "Exercise source exceeds the allowed size.");
      return successResponse(evaluatePublishedCodeExercise({ language, code, html, css }));
    }

    if (path === "/api/v1/learning/progress" && method === "GET") {
      requireRole(account, ["Student", "Admin"]);
      const studentSub = typeof query.studentSub === "string" ? query.studentSub : claims.sub;
      if (studentSub !== claims.sub && account.role !== "Admin") return fail("FORBIDDEN", "You can only view your own progress.", 403);
      const page = await queryPage(documentClient, {
        TableName: TABLE(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :user AND begins_with(userSK, :prefix)",
        ExpressionAttributeValues: { ":user": `USER#${studentSub}`, ":prefix": "PROGRESS#" },
      }, { limit: query.limit, cursor: query.cursor });
      return successResponse(page.items.map(({ PK, SK, userPK, userSK, entityType, ...record }) => record), { meta: { nextCursor: page.nextCursor ?? null } });
    }

    if (path === "/api/v1/learning/history" && method === "GET") {
      requireRole(account, ["Student", "Teacher", "Parent", "Admin"]);
      const studentSub = typeof query.studentSub === "string" ? query.studentSub : claims.sub;
      if (studentSub !== claims.sub && account.role !== "Admin") return fail("FORBIDDEN", "You can only view your own learning history.", 403);
      const page = await queryPage(documentClient, {
        TableName: TABLE(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :user AND begins_with(userSK, :prefix)",
        ExpressionAttributeValues: { ":user": `USER#${studentSub}`, ":prefix": "ACTIVITY#" }, ScanIndexForward: false,
      }, { limit: query.limit, cursor: query.cursor });
      return successResponse(page.items.map(({ PK, SK, userPK, userSK, entityType, ...record }) => record), { meta: { nextCursor: page.nextCursor ?? null } });
    }

    const historyDelete = path.match(/^\/api\/v1\/learning\/history\/([^/]+)$/);
    if (historyDelete && method === "DELETE") {
      requireRole(account, ["Student", "Teacher", "Parent", "Admin"]);
      const activityId = decodeURIComponent(historyDelete[1]);
      let item;
      let cursor;
      do {
        const result = await documentClient.send(new QueryCommand({
          TableName: TABLE(), KeyConditionExpression: "PK = :pk",
          FilterExpression: "activityId = :activityId",
          ExpressionAttributeValues: { ":pk": `STUDENT#${claims.sub}`, ":activityId": activityId },
          ...(cursor ? { ExclusiveStartKey: cursor } : {}),
        }));
        item = (result.Items ?? []).find((record) => record.activityId === activityId);
        cursor = result.LastEvaluatedKey;
      } while (!item && cursor);
      if (!item) return fail("NOT_FOUND", "Activity history entry was not found.", 404);
      await documentClient.send(new DeleteCommand({ TableName: TABLE(), Key: { PK: item.PK, SK: item.SK }, ConditionExpression: "attribute_exists(PK)" }));
      return successResponse({ activityId, deleted: true });
    }

    if (path === "/api/v1/learning/practice-completions" && method === "POST") {
      requireRole(account, ["Student"]);
      const exerciseId = typeof body.exerciseId === "string" ? body.exerciseId.trim() : "";
      const language = typeof body.language === "string" ? body.language : "";
      const code = typeof body.code === "string" ? body.code : "";
      const html = typeof body.html === "string" ? body.html : "";
      const css = typeof body.css === "string" ? body.css : "";
      if (!isPublishedExercise(exerciseId)) return fail("VALIDATION_ERROR", "exerciseId must identify a published exercise.");
      if (code.length > 20000 || html.length > 20000 || css.length > 20000) return fail("VALIDATION_ERROR", "Exercise source exceeds the allowed size.");
      const results = evaluatePublishedCodeExercise({ language, code, html, css });
      if (!results.length || results.some((result) => !result.passed)) return fail("EXERCISE_NOT_PASSED", "Complete every exercise requirement before recording completion.", 409);
      const now = new Date().toISOString();
      const activityId = `PRACTICE_COMPLETED#${exerciseId}`;
      const activity = { PK: `STUDENT#${claims.sub}`, SK: `PROGRESS#EVENT#${activityId}`, userPK: `USER#${claims.sub}`, userSK: `ACTIVITY#${now}#${activityId}`, entityType: "ACTIVITY", type: "PRACTICE_COMPLETED", activityId, exerciseId, xp: 10, createdAt: now };
      try {
        await documentClient.send(new TransactWriteCommand({ TransactItems: [
          { Put: { TableName: TABLE(), Item: activity, ConditionExpression: "attribute_not_exists(PK)" } },
          { Update: { TableName: ACCOUNTS(), Key: { PK: `ACCOUNT#${claims.sub}`, SK: "PROFILE" }, UpdateExpression: "ADD xp :xp", ConditionExpression: "attribute_exists(PK)", ExpressionAttributeValues: { ":xp": 10 } } },
        ] }));
        return successResponse({ exerciseId, activityId, xpAwarded: 10, completedAt: now, badge: "practice-starter" }, { statusCode: 201 });
      } catch (error) {
        if (!isDuplicate(error)) throw error;
        return successResponse({ exerciseId, activityId, xpAwarded: 0, alreadyCompleted: true, badge: "practice-starter" });
      }
    }

    if (path.startsWith("/api/v1/learning/progress/") && method === "PUT") {
      requireRole(account, ["Student"]);
      const lessonId = decodeURIComponent(path.split("/").at(-1));
      const lesson = getLessonById(lessonId);
      if (!lesson) return fail("VALIDATION_ERROR", "lessonId must identify a published lesson.");
      const now = new Date().toISOString();
      const progress = {
        PK: `STUDENT#${claims.sub}`, SK: `PROGRESS#${lessonId}`, userPK: `USER#${claims.sub}`, userSK: `PROGRESS#${lessonId}`,
        entityType: "LESSON_PROGRESS", lessonId, pathId: lesson.pathId, completed: true, completedAt: now,
      };
      const activityId = `LESSON_COMPLETED#${lessonId}`;
      const activity = {
        PK: `STUDENT#${claims.sub}`, SK: `PROGRESS#EVENT#${lessonId}`, userPK: `USER#${claims.sub}`, userSK: `ACTIVITY#${now}#${activityId}`,
        entityType: "ACTIVITY", type: "LESSON_COMPLETED", activityId, lessonId, pathId: lesson.pathId, xp: 10, createdAt: now,
      };
      try {
        await documentClient.send(new TransactWriteCommand({ TransactItems: [
          { Put: { TableName: TABLE(), Item: progress, ConditionExpression: "attribute_not_exists(PK)" } },
          { Update: { TableName: ACCOUNTS(), Key: { PK: `ACCOUNT#${claims.sub}`, SK: "PROFILE" }, UpdateExpression: "ADD xp :xp", ConditionExpression: "attribute_exists(PK)", ExpressionAttributeValues: { ":xp": 10 } } },
          { Put: { TableName: TABLE(), Item: activity, ConditionExpression: "attribute_not_exists(PK)" } },
        ] }));
        return successResponse({ ...progress, xpAwarded: 10 }, { statusCode: 201 });
      } catch (error) {
        if (!isDuplicate(error)) throw error;
        const existing = await documentClient.send(new GetCommand({ TableName: TABLE(), Key: { PK: `STUDENT#${claims.sub}`, SK: `PROGRESS#${lessonId}` }, ConsistentRead: true }));
        if (existing.Item) return successResponse({ ...existing.Item, xpAwarded: 0, alreadyCompleted: true });
        throw error;
      }
    }
    return null;
  } catch (error) {
    if (error?.statusCode) return fail(error.code ?? "FORBIDDEN", error.message, error.statusCode);
    if (error?.code === "VALIDATION_ERROR") return fail(error.code, error.message, 400);
    throw error;
  }
}
