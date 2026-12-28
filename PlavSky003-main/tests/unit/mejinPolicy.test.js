import { describe, expect, it } from "vitest";
import { canAccessMejin } from "../../src/services/mejinPolicy.js";

describe("Mejin role policy", () => {
  it.each(["Student", "Teacher", "Parent"])("allows %s on the standalone page", (role) => {
    expect(canAccessMejin(role)).toBe(true);
  });

  it.each(["Teacher", "Parent", "Admin"])("denies %s from embedded and compact chat", (role) => {
    expect(canAccessMejin(role, "embedded")).toBe(false);
    expect(canAccessMejin(role, "compact")).toBe(false);
  });

  it("denies Admin from every Mejin surface", () => {
    expect(canAccessMejin("Admin")).toBe(false);
    expect(canAccessMejin("Admin", "embedded")).toBe(false);
  });
});
