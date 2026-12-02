import { GetCommand, QueryCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse } from "../lib/response.js";
import { fail, recordsTable } from "./shared.js";

async function classroomSummary(documentClient, classroom) {
  const members = await documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "ClassroomRecordsIndex", KeyConditionExpression: "classroomPK = :pk AND begins_with(classroomSK, :prefix)", ExpressionAttributeValues: { ":pk": `CLASSROOM#${classroom.id}`, ":prefix": "MEMBER#" } }));
  return { classroomId: classroom.id, name: classroom.name, memberCount: (members.Items ?? []).length, status: classroom.status, createdAt: classroom.createdAt };
}
export async function handleAnalyticsRoute({ method, path, claims, account, documentClient }) {
  if (!path?.startsWith("/api/v1/analytics/")) return null;
  try {
    requireRole(account, ["Teacher", "Admin"]);
    if (path === "/api/v1/analytics/overview" && method === "GET") {
      const result = account.role === "Admin"
        ? await documentClient.send(new ScanCommand({ TableName: recordsTable(), FilterExpression: "entityType = :type", ExpressionAttributeValues: { ":type": "CLASSROOM" } }))
        : await documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${claims.sub}`, ":prefix": "CLASSROOM#" } }));
      const classrooms = (result.Items ?? []).filter((item) => item.entityType === "CLASSROOM" || item.classroomId).map((item) => ({ id: item.id ?? item.classroomId, name: item.name ?? item.classroomName, ownerSub: item.ownerSub ?? claims.sub, status: item.status ?? "active", createdAt: item.createdAt }));
      const summaries = await Promise.all(classrooms.map((classroom) => classroomSummary(documentClient, classroom)));
      return successResponse({ classroomCount: summaries.length, studentCount: summaries.reduce((sum, item) => sum + item.memberCount, 0), classrooms: summaries });
    }
    const match = path.match(/^\/api\/v1\/analytics\/classrooms\/([^/]+)$/);
    if (match && method === "GET") {
      const id = decodeURIComponent(match[1]); const result = await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `CLASSROOM#${id}`, SK: "META" }, ConsistentRead: true }));
      const classroom = result.Item; if (!classroom) return fail("NOT_FOUND", "Classroom not found.", 404);
      if (account.role !== "Admin" && classroom.ownerSub !== claims.sub) return fail("FORBIDDEN", "Only the owning Teacher or an Admin can view classroom analytics.", 403);
      const members = await documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "ClassroomRecordsIndex", KeyConditionExpression: "classroomPK = :pk AND begins_with(classroomSK, :prefix)", ExpressionAttributeValues: { ":pk": `CLASSROOM#${id}`, ":prefix": "MEMBER#" } }));
      const students = [];
      for (const member of members.Items ?? []) {
        const [profile, progress, goals, submissions] = await Promise.all([
          documentClient.send(new GetCommand({ TableName: process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts", Key: { PK: `ACCOUNT#${member.studentSub}`, SK: "PROFILE" } })),
          documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${member.studentSub}`, ":prefix": "PROGRESS#" } })),
          documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `STUDENT#${member.studentSub}`, ":prefix": "GOAL#" } })),
          documentClient.send(new QueryCommand({ TableName: recordsTable(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": `USER#${member.studentSub}`, ":prefix": "SUBMISSION#" } })),
        ]);
        students.push({ studentSub: member.studentSub, name: profile.Item?.displayName ?? member.studentName, xp: profile.Item?.xp ?? 0, completedLessons: (progress.Items ?? []).length, goals: (goals.Items ?? []).length, submissions: (submissions.Items ?? []).length });
      }
      return successResponse({ classroomId: id, name: classroom.name, studentCount: students.length, students });
    }
    return null;
  } catch (error) {
    if (error?.statusCode) return fail(error.code ?? "FORBIDDEN", error.message, error.statusCode);
    throw error;
  }
}
