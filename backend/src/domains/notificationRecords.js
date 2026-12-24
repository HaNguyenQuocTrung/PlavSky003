import { randomUUID } from "node:crypto";

/** Build a notification item for inclusion in the same DynamoDB transaction as its domain event. */
export function createNotificationRecord({ recipientSub, recipientRole = "Student", type = "general", title, body, route = "/dashboard", entityId = null, action = null, now = new Date().toISOString() }) {
  if (typeof recipientSub !== "string" || !recipientSub.trim()) throw new TypeError("recipientSub is required.");
  const id = randomUUID();
  return {
    PK: `USER#${recipientSub}`,
    SK: `NOTIFICATION#${now}#${id}`,
    entityType: "NOTIFICATION",
    id,
    userSub: recipientSub,
    role: recipientRole,
    type,
    title: { en: title?.en || "New notification", vi: title?.vi || title?.en || "Thông báo mới" },
    body: { en: body?.en || "", vi: body?.vi || body?.en || "" },
    route,
    entityId,
    targetId: entityId,
    action,
    createdAt: now,
    readAt: null,
  };
}
