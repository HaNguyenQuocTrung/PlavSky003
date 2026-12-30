import { randomBytes, randomUUID } from "node:crypto";
import { GetCommand, PutCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole, requireOwnership } from "../lib/auth.js";
import { successResponse, errorResponse } from "../lib/response.js";
import { sanitizePayload } from "../lib/validation.js";
import { queryAllPages, queryPage } from "../lib/dynamo.js";

const TABLE = () => process.env.RECORDS_TABLE ?? "PlavSkyRecords";
const ACCOUNTS = () => process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts";
const clean = (value) => sanitizePayload(value ?? {});
const fail = (code, message, statusCode = 400) => errorResponse(code, message, { statusCode });
const isConditional = (error) => error?.name === "ConditionalCheckFailedException" || error?.name === "TransactionCanceledException";
const idFrom = (path, prefix) => path.match(new RegExp(`^/api/v1/${prefix}/([^/]+)`))?.[1];
const classroomKey = (id) => ({ PK: `CLASSROOM#${id}`, SK: "META" });

export async function getClassroom(documentClient, id) {
  const result = await documentClient.send(new GetCommand({ TableName: TABLE(), Key: classroomKey(id), ConsistentRead: true }));
  return result.Item;
}

async function roster(documentClient, id) {
  const result = await queryAllPages(documentClient, {
    TableName: TABLE(), IndexName: "ClassroomRecordsIndex", KeyConditionExpression: "classroomPK = :pk",
    ExpressionAttributeValues: { ":pk": `CLASSROOM#${id}` },
  });
  return result.items;
}

export async function hydrateClassroomMembers(documentClient, members = []) {
  return Promise.all(members.filter((member) => member?.studentSub).map(async (member) => {
    let profile = {};
    try {
      profile = (await documentClient.send(new GetCommand({
        TableName: ACCOUNTS(), Key: { PK: `ACCOUNT#${member.studentSub}`, SK: "PROFILE" }, ConsistentRead: true,
      }))).Item ?? {};
    } catch { /* Keep the membership snapshot usable when an account lookup fails. */ }
    const email = profile.email || member.email || member.studentEmail || "";
    const memberName = member.studentName === "Student" ? "" : member.studentName;
    const name = profile.displayName || profile.fullName || profile.name || member.displayName || member.fullName || member.name || memberName || email || profile.studentId || member.studentId || member.studentSub;
    return { studentSub: member.studentSub, name, displayName: name, email, studentId: profile.studentId || member.studentId || "", joinedAt: member.joinedAt || null };
  }));
}

export function membershipItem(classroom, studentSub, studentProfile = {}) {
  return {
    PK: `CLASSROOM#${classroom.id}`, SK: `MEMBER#${studentSub}`,
    userPK: `USER#${studentSub}`, userSK: `CLASSROOM#${classroom.id}`,
    classroomPK: `CLASSROOM#${classroom.id}`, classroomSK: `MEMBER#${studentSub}`,
    classroomId: classroom.id, classroomName: classroom.name, studentSub, studentName: studentProfile.displayName ?? studentProfile.name ?? "Student", role: "member",
    joinedAt: new Date().toISOString(), entityType: "CLASSROOM_MEMBER",
  };
}

export async function handleClassroomsRoute({ method, path, claims, account, documentClient, body, query = {} }) {
  if (!path?.startsWith("/api/v1/classrooms")) return null;
  const payload = clean(body);
  const id = idFrom(path, "classrooms");
  const segments = path.split("/").filter(Boolean);
  try {
    if (method === "GET" && path === "/api/v1/classrooms") {
      if (account.role === "Admin") {
        const page = await queryPage(documentClient, { TableName: TABLE(), IndexName: "AdminClassroomsIndex", KeyConditionExpression: "adminClassroomPK = :pk", ExpressionAttributeValues: { ":pk": "ADMIN#CLASSROOMS" } }, { limit: query.limit, cursor: query.cursor });
        return successResponse(page.items, { meta: { nextCursor: page.nextCursor ?? null } });
      }
      const page = await queryPage(documentClient, { TableName: TABLE(), IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :user AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":user": `USER#${claims.sub}`, ":prefix": "CLASSROOM#" } }, { limit: query.limit, cursor: query.cursor });
      return successResponse(page.items.map(({ id, classroomId, classroomName, name, role, joinedAt }) => ({ id: classroomId ?? id, classroomId: classroomId ?? id, name: classroomName ?? name, role: role ?? "owner", joinedAt })), { meta: { nextCursor: page.nextCursor ?? null } });
    }

    if (method === "POST" && path === "/api/v1/classrooms") {
      requireRole(account, ["Teacher", "Admin"]);
      if (typeof payload.name !== "string" || !payload.name.trim()) return fail("VALIDATION_ERROR", "Classroom name is required.");
      const classroomId = randomUUID();
      const inviteCode = randomBytes(5).toString("hex").toUpperCase();
      const now = new Date().toISOString();
      const classroom = {
        ...classroomKey(classroomId), id: classroomId, entityType: "CLASSROOM", adminClassroomPK: "ADMIN#CLASSROOMS", adminClassroomSK: `${now}#${classroomId}`, name: payload.name.trim().slice(0, 120),
        description: typeof payload.description === "string" ? payload.description.trim().slice(0, 1000) : "",
        subject: typeof payload.subject === "string" ? payload.subject.trim().slice(0, 80) : "",
        gradeLevel: typeof payload.gradeLevel === "string" ? payload.gradeLevel.trim().slice(0, 80) : "",
        ownerSub: claims.sub, ownerName: account.name ?? account.displayName ?? "Teacher", status: "active",
        inviteCode, memberCount: 0, createdAt: now, updatedAt: now,
        userPK: `USER#${claims.sub}`, userSK: `CLASSROOM#${classroomId}`,
      };
      await documentClient.send(new TransactWriteCommand({ TransactItems: [
        { Put: { TableName: TABLE(), Item: classroom, ConditionExpression: "attribute_not_exists(PK)" } },
        { Put: { TableName: TABLE(), Item: { PK: `INVITE#${inviteCode}`, SK: "CLASSROOM", classroomId, createdAt: now }, ConditionExpression: "attribute_not_exists(PK)" } },
      ] }));
      return successResponse(classroom, { statusCode: 201 });
    }

    if (method === "POST" && path === "/api/v1/classrooms/join") {
      requireRole(account, ["Student"]);
      const inviteCode = typeof payload.inviteCode === "string" ? payload.inviteCode.trim().toUpperCase() : "";
      if (!/^[A-F0-9]{10}$/.test(inviteCode)) return fail("VALIDATION_ERROR", "A valid classroom invite code is required.");
      const invite = await documentClient.send(new GetCommand({ TableName: TABLE(), Key: { PK: `INVITE#${inviteCode}`, SK: "CLASSROOM" }, ConsistentRead: true }));
      if (!invite.Item) return fail("NOT_FOUND", "The invite code is invalid or expired.", 404);
      const classroom = await getClassroom(documentClient, invite.Item.classroomId);
      if (!classroom || classroom.status !== "active") return fail("NOT_FOUND", "The classroom is unavailable.", 404);
      const member = membershipItem(classroom, claims.sub, account);
      try {
        await documentClient.send(new TransactWriteCommand({ TransactItems: [
          { Put: { TableName: TABLE(), Item: member, ConditionExpression: "attribute_not_exists(PK)" } },
          { Update: { TableName: TABLE(), Key: classroomKey(classroom.id), UpdateExpression: "SET updatedAt = :now ADD memberCount :one", ConditionExpression: "#status = :active", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":one": 1, ":now": new Date().toISOString(), ":active": "active" } } },
          { Update: { TableName: process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts", Key: { PK: `ACCOUNT#${claims.sub}`, SK: "PROFILE" }, UpdateExpression: "ADD classroomEnrollmentCount :one", ConditionExpression: "#role = :student AND #status = :active", ExpressionAttributeNames: { "#role": "role", "#status": "status" }, ExpressionAttributeValues: { ":one": 1, ":student": "Student", ":active": "active" } } },
        ] }));
      } catch (error) {
        if (isConditional(error)) return fail("CONFLICT", "You have already joined this classroom.", 409);
        throw error;
      }
      return successResponse({ classroomId: classroom.id, name: classroom.name, joined: true }, { statusCode: 201 });
    }

    if (!id) return null;
    const classroom = await getClassroom(documentClient, id);
    if (!classroom) return fail("NOT_FOUND", "Classroom not found.", 404);
    const isOwner = account.role === "Admin" || classroom.ownerSub === claims.sub;
    const isMember = account.role === "Student" && (await documentClient.send(new GetCommand({ TableName: TABLE(), Key: { PK: `CLASSROOM#${id}`, SK: `MEMBER#${claims.sub}` } }))).Item;

    if (method === "GET" && segments.length === 4) {
      if (!isOwner && !isMember) return fail("FORBIDDEN", "You do not have access to this classroom.", 403);
      const members = await roster(documentClient, id);
      return successResponse({ ...classroom, inviteCode: isOwner ? classroom.inviteCode : undefined, members: await hydrateClassroomMembers(documentClient, members) });
    }
    if ((segments[4] === "roster" || segments[4] === "members") && segments.length === 5 && method === "GET") {
      if (!isOwner) return fail("FORBIDDEN", "Only the classroom owner or an Admin can view its roster.", 403);
      return successResponse(await hydrateClassroomMembers(documentClient, await roster(documentClient, id)));
    }
    if (segments[4] === "members" && segments.length === 6 && method === "DELETE") {
      if (!isOwner) return fail("FORBIDDEN", "Only the classroom owner or an Admin can remove members.", 403);
      const studentSub = segments[5];
      const memberKey = { PK: `CLASSROOM#${id}`, SK: `MEMBER#${studentSub}` };
      await documentClient.send(new TransactWriteCommand({ TransactItems: [
        { Delete: { TableName: TABLE(), Key: memberKey, ConditionExpression: "attribute_exists(PK)" } },
        { Update: { TableName: TABLE(), Key: classroomKey(id), UpdateExpression: "ADD memberCount :minus", ExpressionAttributeValues: { ":minus": -1 } } },
        { Update: { TableName: process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts", Key: { PK: `ACCOUNT#${studentSub}`, SK: "PROFILE" }, UpdateExpression: "ADD classroomEnrollmentCount :minus", ConditionExpression: "#role = :student AND classroomEnrollmentCount >= :one", ExpressionAttributeNames: { "#role": "role" }, ExpressionAttributeValues: { ":minus": -1, ":one": 1, ":student": "Student" } } },
      ] }));
      return successResponse({ classroomId: id, studentSub, removed: true });
    }
    if (method === "PATCH" && segments.length === 4) {
      requireOwnership(account, classroom);
      const allowed = ["name", "description", "subject", "gradeLevel"];
      const changes = Object.fromEntries(allowed.filter((key) => payload[key] !== undefined).map((key) => [key, typeof payload[key] === "string" ? payload[key].trim().slice(0, key === "description" ? 1000 : 120) : ""]));
      if (payload.status !== undefined) {
        if (!["active", "archived"].includes(payload.status)) return fail("VALIDATION_ERROR", "status must be active or archived.");
        changes.status = payload.status;
      }
      if (!Object.keys(changes).length) return fail("VALIDATION_ERROR", "Provide at least one editable classroom field.");
      const names = Object.fromEntries(Object.keys(changes).map((key) => [`#${key}`, key]));
      const values = Object.fromEntries(Object.entries(changes).map(([key, value]) => [`:${key}`, value]));
      values[":now"] = new Date().toISOString();
      const expression = `SET ${Object.keys(changes).map((key) => `#${key} = :${key}`).join(", ")}, updatedAt = :now`;
      const updated = await documentClient.send(new UpdateCommand({ TableName: TABLE(), Key: classroomKey(id), UpdateExpression: expression, ExpressionAttributeNames: names, ExpressionAttributeValues: values, ReturnValues: "ALL_NEW" }));
      return successResponse(updated.Attributes);
    }
    if (method === "DELETE" && segments.length === 4) {
      requireOwnership(account, classroom);
      const members = await roster(documentClient, id);
      const deletes = [{ Delete: { TableName: TABLE(), Key: classroomKey(id) } }, { Delete: { TableName: TABLE(), Key: { PK: `INVITE#${classroom.inviteCode}`, SK: "CLASSROOM" } } }, ...members.map((member) => ({ Delete: { TableName: TABLE(), Key: { PK: member.PK, SK: member.SK } } }))];
      for (let offset = 0; offset < deletes.length; offset += 100) await documentClient.send(new TransactWriteCommand({ TransactItems: deletes.slice(offset, offset + 100) }));
      return successResponse({ classroomId: id, deleted: true });
    }
    return null;
  } catch (error) {
    if (error?.statusCode) return fail(error.code ?? "FORBIDDEN", error.message, error.statusCode);
    if (isConditional(error)) return fail("CONFLICT", "The classroom changed while this request was being processed.", 409);
    throw error;
  }
}
