const unwrap = async (request) => (await request).data;
const idPath = (id) => encodeURIComponent(String(id));
const editableFields = ["title", "description", "deadline", "targetValue", "currentValue", "unit", "type", "targetPathId", "targetCount"];

export function toGoalUpdatePayload(updates = {}) {
  return Object.fromEntries(editableFields.filter((field) => Object.hasOwn(updates, field)).map((field) => [field, updates[field]]));
}

export function createGoalsRepository(apiClient) {
  if (!apiClient) throw new TypeError("An API client is required.");
  return {
    async list() {
      const data = await unwrap(apiClient.get("/api/v1/goals"));
      return Array.isArray(data) ? data : [];
    },
    create(goal) { return unwrap(apiClient.post("/api/v1/goals", goal)); },
    update(id, changes) { return unwrap(apiClient.patch(`/api/v1/goals/${idPath(id)}`, changes)); },
    async remove(id) { return unwrap(apiClient.delete(`/api/v1/goals/${idPath(id)}`)); },
  };
}
