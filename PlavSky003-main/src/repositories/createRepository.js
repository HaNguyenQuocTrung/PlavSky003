const defaultId = () =>
  globalThis.crypto?.randomUUID?.() ||
  `record-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function normalizeEntityRecord(value, { idFactory = defaultId, now = () => new Date().toISOString(), touchUpdatedAt = true } = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new TypeError("Repository records must be objects.");
  const timestamp = now();
  const id = typeof value.id === "string" && value.id.trim() ? value.id : idFactory();
  const userId = value.userId ?? value.ownerUserId ?? value.studentEmail ?? value.teacherEmail ?? value.parentEmail ?? value.submitter?.email ?? null;
  const classroomId = value.classroomId ?? value.classId ?? null;
  return {
    ...value,
    id,
    userId,
    classroomId,
    createdAt: value.createdAt || timestamp,
    updatedAt: touchUpdatedAt ? timestamp : (value.updatedAt || value.createdAt || timestamp),
    status: value.status || "active",
  };
}

export function createLocalStorageAdapter(storageKey, storageProvider = () => globalThis.localStorage) {
  const read = () => {
    const storage = storageProvider();
    if (!storage) throw new Error("Browser storage is unavailable.");
    const raw = storage.getItem(storageKey);
    if (raw === null) return [];
    const records = JSON.parse(raw);
    if (!Array.isArray(records)) throw new Error(`Stored ${storageKey} data is invalid.`);
    return records;
  };
  const write = (records) => {
    const storage = storageProvider();
    if (!storage) throw new Error("Browser storage is unavailable.");
    storage.setItem(storageKey, JSON.stringify(records));
  };
  return {
    async list() { return read(); },
    async get(id) { return read().find((record) => record.id === id) ?? null; },
    async put(record) {
      const records = read();
      const index = records.findIndex((item) => item.id === record.id);
      if (index < 0) records.push(record);
      else records[index] = record;
      write(records);
      return record;
    },
    async remove(id) {
      const records = read();
      const next = records.filter((record) => record.id !== id);
      write(next);
      return next.length !== records.length;
    },
    async replaceAll(records) { write(records); return records; },
  };
}

export function createRepository({ adapter, idFactory = defaultId, now = () => new Date().toISOString() }) {
  if (!adapter || typeof adapter.list !== "function" || typeof adapter.get !== "function" || typeof adapter.put !== "function" || typeof adapter.remove !== "function")
    throw new TypeError("A repository adapter must implement list, get, put, and remove.");
  return {
    async list({ userId, classroomId, status } = {}) {
      const records = await adapter.list();
      return records.filter((record) =>
        (userId === undefined || record.userId === userId) &&
        (classroomId === undefined || record.classroomId === classroomId) &&
        (status === undefined || record.status === status),
      );
    },
    async get(id) { return adapter.get(id); },
    async create(value) {
      const record = normalizeEntityRecord(value, { idFactory, now });
      if (await adapter.get(record.id)) throw new Error(`Record ${record.id} already exists.`);
      return adapter.put(record);
    },
    async update(id, changes) {
      const existing = await adapter.get(id);
      if (!existing) return null;
      const record = normalizeEntityRecord({ ...existing, ...changes, id, createdAt: existing.createdAt }, { idFactory, now });
      return adapter.put(record);
    },
    async upsert(value) {
      const existing = value?.id ? await adapter.get(value.id) : null;
      const record = existing
        ? normalizeEntityRecord({ ...existing, ...value, createdAt: existing.createdAt }, { idFactory, now })
        : normalizeEntityRecord(value, { idFactory, now });
      return adapter.put(record);
    },
    async remove(id) { return adapter.remove(id); },
    async replaceAll(values) {
      if (typeof adapter.replaceAll !== "function") throw new Error("This adapter does not support replacing records.");
      const records = values.map((value) => normalizeEntityRecord(value, { idFactory, now, touchUpdatedAt: false }));
      return adapter.replaceAll(records);
    },
  };
}
