import { describe, expect, it } from "vitest";
import { migrateLegacyGoals } from "../../src/utils/migrations";

function storageWith(values = {}) {
  const data = new Map(Object.entries(values));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
  };
}

describe("legacy local storage migrations", () => {
  it("moves legacy goals into the first active account's scoped key", () => {
    const legacy = JSON.stringify([{ id: "old-goal", title: "Keep me" }]);
    const storage = storageWith({ "plavsky-goals": legacy });
    expect(migrateLegacyGoals(storage, "Account-123")).toBe(true);
    expect(storage.getItem("plavsky-goals:account-123")).toBe(legacy);
    expect(storage.getItem("plavsky-goals")).toBe(legacy);
  });

  it("never overwrites an account's existing goals", () => {
    const storage = storageWith({ "plavsky-goals": "[]", "plavsky-goals:account-123": "[{\"id\":\"new\"}]" });
    expect(migrateLegacyGoals(storage, "account-123")).toBe(false);
    expect(storage.getItem("plavsky-goals:account-123")).toBe("[{\"id\":\"new\"}]");
  });
});
