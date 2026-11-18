import { describe, expect, it } from "vitest";
import { createAccountId, snapshotAccount } from "../../src/context/demo/authDomain.js";

const baseState = {
  profile: { name: "Alex", email: "alex@example.test", role: "Student" },
  progress: {}, xp: 0, history: [], quizResults: {}, preferences: {},
};

describe("Mejin account identity", () => {
  it("creates unique opaque account identifiers", () => {
    const first = createAccountId();
    const second = createAccountId();
    expect(first).toEqual(expect.any(String));
    expect(first.length).toBeGreaterThan(10);
    expect(second).not.toBe(first);
  });

  it("preserves a stable ID when taking account snapshots", () => {
    const profile = { ...baseState.profile, id: "acct-stable-123" };
    expect(snapshotAccount({ ...baseState, profile }).profile.id).toBe("acct-stable-123");
  });

  it("migrates a legacy profile without an ID to an opaque ID", () => {
    const snapshot = snapshotAccount(baseState);
    expect(snapshot.profile.id).toMatch(/^acct-|^[0-9a-f-]{36}$/i);
  });
});
