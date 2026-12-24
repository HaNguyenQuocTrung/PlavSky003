import { IS_AWS_MODE } from "../config/appMode";
import { apiClient } from "../services/apiClient";

const STORAGE_KEY = "plavsky-notifications";
const EVENT_NAME = "plavsky:notifications-changed";
const nowIso = () => new Date().toISOString();
const createId = () => globalThis.crypto?.randomUUID?.() || `notification-${Date.now()}-${Math.random().toString(36).slice(2)}`;

function read(storage = globalThis.localStorage) {
  if (!storage) return [];
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return [];
  const records = JSON.parse(raw);
  if (!Array.isArray(records)) throw new Error("Stored notifications data is invalid.");
  return records;
}
function write(records, storage = globalThis.localStorage) {
  if (!storage) throw new Error("Browser storage is unavailable.");
  storage.setItem(STORAGE_KEY, JSON.stringify(records));
  if (typeof globalThis.CustomEvent === "function") {
    const detail = { storageKey: STORAGE_KEY };
    if (typeof globalThis.dispatchEvent === "function")
      globalThis.dispatchEvent(new CustomEvent(EVENT_NAME, { detail }));
    if (globalThis.document?.dispatchEvent)
      globalThis.document.dispatchEvent(new CustomEvent(EVENT_NAME, { detail }));
  }
  return records;
}

export function createNotificationRepository({ storageProvider = () => globalThis.localStorage, idFactory = createId, now = nowIso } = {}) {
  const all = () => read(storageProvider());
  const save = (records) => write(records, storageProvider());
  return {
    async listByUser(userId, { unreadOnly = false, limit = 50 } = {}) {
      if (!userId) return [];
      const normalizedUserId = String(userId).trim().toLowerCase();
      return all().filter((item) => item.userId === normalizedUserId && (!unreadOnly || !item.readAt))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, limit);
    },
    async getUnreadCount(userId) {
      if (!userId) return 0;
      const normalizedUserId = String(userId).trim().toLowerCase();
      return all().filter((item) => item.userId === normalizedUserId && !item.readAt).length;
    },
    async markAsRead(notificationId, userId) {
      const normalizedUserId = userId ? String(userId).trim().toLowerCase() : null;
      let updated = null;
      save(all().map((item) => {
        if (item.id !== notificationId || (normalizedUserId && item.userId !== normalizedUserId)) return item;
        updated = { ...item, readAt: item.readAt || now() };
        return updated;
      }));
      return updated;
    },
    async markAllAsRead(userId) {
      if (!userId) return 0;
      const normalizedUserId = String(userId).trim().toLowerCase();
      const timestamp = now();
      let count = 0;
      save(all().map((item) => {
        if (item.userId !== normalizedUserId || item.readAt) return item;
        count += 1;
        return { ...item, readAt: timestamp };
      }));
      return count;
    },
    async createNotification(value) {
      if (!value || typeof value !== "object" || !value.userId) throw new TypeError("A notification recipient is required.");
      const record = {
        id: value.id || idFactory(), userId: String(value.userId).trim().toLowerCase(),
        role: value.role || "Student", type: value.type || "general",
        title: { en: value.title?.en || "New notification", vi: value.title?.vi || value.title?.en || "Thông báo mới" },
        body: { en: value.body?.en || "", vi: value.body?.vi || value.body?.en || "" },
        route: value.route || "/dashboard", entityId: value.entityId || value.targetId || null,
        targetId: value.targetId || value.focusId || value.entityId || null,
        focusId: value.focusId || value.targetId || value.entityId || null,
        action: value.action || null,
        createdAt: value.createdAt || now(), readAt: null,
      };
      save([record, ...all()].slice(0, 1000));
      return record;
    },
  };
}

export function createAwsNotificationRepository(client = apiClient) {
  return {
  async listByUser(_userId, { unreadOnly = false, limit = 50 } = {}) {
    const { data } = await client.get("/api/v1/notifications");
    return (Array.isArray(data) ? data : []).filter((item) => !unreadOnly || !item.readAt).slice(0, limit);
  },
  async getUnreadCount() { return (await this.listByUser(null, { unreadOnly: true })).length; },
  async markAsRead(id) { return (await client.patch(`/api/v1/notifications/${encodeURIComponent(String(id))}/read`, {})).data; },
  async markAllAsRead() { return (await client.post("/api/v1/notifications/read-all", {})).data?.markedRead || 0; },
  async createNotification() { return { skipped: true, reason: "Notifications are persisted by authenticated backend domain transactions." }; },
  };
}

export const notificationRepository = IS_AWS_MODE ? createAwsNotificationRepository() : createNotificationRepository();
export { EVENT_NAME as NOTIFICATION_CHANGE_EVENT };
