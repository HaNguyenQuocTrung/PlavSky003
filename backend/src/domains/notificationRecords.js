import { createHash, randomUUID } from "node:crypto";
import { PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const TABLE = () => process.env.RECORDS_TABLE ?? "PlavSkyRecords";
const OUTBOX_PK = "OUTBOX#NOTIFICATION";

/** Build a notification item for small, transactional domain events. */
export function createNotificationRecord({ recipientSub, recipientRole = "Student", type = "general", title, body, route = "/dashboard", entityId = null, action = null, now = new Date().toISOString() }) {
  if (typeof recipientSub !== "string" || !recipientSub.trim()) throw new TypeError("recipientSub is required.");
  const id = randomUUID();
  return {
    PK: `USER#${recipientSub}`, SK: `NOTIFICATION#${now}#${id}`, entityType: "NOTIFICATION", id,
    userSub: recipientSub, role: recipientRole, type,
    title: { en: title?.en || "New notification", vi: title?.vi || title?.en || "Thông báo mới" },
    body: { en: body?.en || "", vi: body?.vi || body?.en || "" },
    route, entityId, targetId: entityId, action, createdAt: now, readAt: null,
  };
}

/** A single durable event carries either explicit recipients or an indexed recipient source. */
export function createNotificationOutboxRecord({ recipients, recipientSource, recipientRole = "Student", type = "general", title, body, route = "/dashboard", entityId = null, action = null, now = new Date().toISOString(), eventId = randomUUID() }) {
  const hasRecipients = Array.isArray(recipients) && recipients.every((sub) => typeof sub === "string" && sub.trim()) && recipients.length <= 5000;
  const validSource = recipientSource?.type === "classroomMembers" && typeof recipientSource.classroomId === "string" && recipientSource.classroomId.trim();
  if ((!hasRecipients && !validSource) || (hasRecipients && validSource)) throw new TypeError("Provide either at most 5000 valid recipients or a supported recipient source.");
  return {
    PK: OUTBOX_PK, SK: `EVENT#${now}#${eventId}`, entityType: "NOTIFICATION_OUTBOX", eventId,
    ...(hasRecipients ? { recipients: [...new Set(recipients)] } : { recipientSource }), recipientRole, type,
    title: { en: title?.en || "New notification", vi: title?.vi || title?.en || "Thông báo mới" },
    body: { en: body?.en || "", vi: body?.vi || body?.en || "" },
    route, entityId, action, createdAt: now, status: "pending", attempts: 0,
  };
}

function notificationFromOutbox(event, recipientSub) {
  const id = createHash("sha256").update(`${event.eventId}:${recipientSub}`).digest("hex").slice(0, 32);
  return {
    PK: `USER#${recipientSub}`, SK: `NOTIFICATION#${event.createdAt}#${id}`, entityType: "NOTIFICATION", id,
    userSub: recipientSub, role: event.recipientRole, type: event.type, title: event.title, body: event.body,
    route: event.route, entityId: event.entityId, targetId: event.entityId, action: event.action,
    createdAt: event.createdAt, readAt: null, outboxEventId: event.eventId,
  };
}

const isConditional = (error) => error?.name === "ConditionalCheckFailedException";

/** Idempotently delivers an event and persists either completion or retry state. */
export async function processNotificationOutboxItem(documentClient, event, { maxAttempts = 8, concurrency = 10, batchSize = 100, now = new Date().toISOString() } = {}) {
  if (!event || event.entityType !== "NOTIFICATION_OUTBOX" || (!Array.isArray(event.recipients) && !event.recipientSource)) throw new TypeError("A valid notification outbox event is required.");
  let delivered = 0;
  try {
    let recipients = event.recipients;
    let nextCursor;
    if (event.recipientSource?.type === "classroomMembers") {
      const roster = await documentClient.send(new QueryCommand({ TableName: TABLE(), IndexName: "ClassroomRecordsIndex", KeyConditionExpression: "classroomPK = :pk AND begins_with(classroomSK, :prefix)", ExpressionAttributeValues: { ":pk": `CLASSROOM#${event.recipientSource.classroomId}`, ":prefix": "MEMBER#" }, Limit: Math.min(Math.max(Number(batchSize) || 100, 1), 100), ...(event.recipientCursor ? { ExclusiveStartKey: event.recipientCursor } : {}) }));
      recipients = (roster.Items ?? []).map((member) => member.studentSub).filter(Boolean);
      nextCursor = roster.LastEvaluatedKey;
    }
    const concurrencyLimit = Math.min(Math.max(Number(concurrency) || 10, 1), 25);
    for (let offset = 0; offset < recipients.length; offset += concurrencyLimit) {
      const batch = recipients.slice(offset, offset + concurrencyLimit);
      const results = await Promise.all(batch.map(async (recipientSub) => {
        try {
          await documentClient.send(new PutCommand({ TableName: TABLE(), Item: notificationFromOutbox(event, recipientSub), ConditionExpression: "attribute_not_exists(PK)" }));
          return true;
        } catch (error) {
          if (isConditional(error)) return true;
          throw error;
        }
      }));
      delivered += results.filter(Boolean).length;
    }
    const status = nextCursor ? "pending" : "processed";
    await documentClient.send(new UpdateCommand({ TableName: TABLE(), Key: { PK: event.PK, SK: event.SK }, UpdateExpression: nextCursor ? "SET #status = :status, recipientCursor = :cursor ADD attempts :one, deliveredCount :count" : "SET #status = :status, processedAt = :now ADD attempts :one, deliveredCount :count REMOVE recipientCursor", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":status": status, ":now": now, ":one": 1, ":count": delivered, ...(nextCursor ? { ":cursor": nextCursor } : {}) } }));
    return { eventId: event.eventId, status, delivered, nextCursor: nextCursor ?? null };
  } catch (error) {
    const attempts = (event.attempts ?? 0) + 1;
    const status = attempts >= maxAttempts ? "dead" : "pending";
    const retryAt = new Date(Date.parse(now) + Math.min(60_000 * (2 ** Math.min(attempts, 6)), 3_600_000)).toISOString();
    await documentClient.send(new UpdateCommand({ TableName: TABLE(), Key: { PK: event.PK, SK: event.SK }, UpdateExpression: "SET #status = :status, attempts = :attempts, lastError = :error, retryAt = :retryAt", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":status": status, ":attempts": attempts, ":error": String(error?.message ?? "delivery failed").slice(0, 500), ":retryAt": retryAt } }));
    return { eventId: event.eventId, status, delivered, attempts };
  }
}

/** Process one bounded page of pending outbox events; a scheduled worker can invoke this repeatedly. */
export async function processPendingNotificationOutbox(documentClient, { limit = 10, now = new Date().toISOString(), ...options } = {}) {
  const result = await documentClient.send(new QueryCommand({ TableName: TABLE(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", FilterExpression: "#status = :pending AND (attribute_not_exists(retryAt) OR retryAt <= :now)", ExpressionAttributeNames: { "#status": "status" }, ExpressionAttributeValues: { ":pk": OUTBOX_PK, ":prefix": "EVENT#", ":pending": "pending", ":now": now }, Limit: Math.min(Math.max(Number(limit) || 10, 1), 25) }));
  const outcomes = [];
  for (const event of result.Items ?? []) outcomes.push(await processNotificationOutboxItem(documentClient, event, options));
  return { outcomes, nextCursor: result.LastEvaluatedKey ?? null };
}
