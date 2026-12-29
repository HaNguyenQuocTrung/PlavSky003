import { describe, expect, it } from "vitest";
import { canAccessPlavSkyAI } from "../../src/services/plavskyAiPolicy.js";

describe("PlavSky AI role policy", () => {
  it.each(["Student", "Teacher", "Parent"])("allows %s on the standalone page", (role) => {
    expect(canAccessPlavSkyAI(role)).toBe(true);
  });

  it.each(["Teacher", "Parent", "Admin"])("denies %s from embedded and compact chat", (role) => {
    expect(canAccessPlavSkyAI(role, "embedded")).toBe(false);
    expect(canAccessPlavSkyAI(role, "compact")).toBe(false);
  });

  it("denies Admin from every PlavSky AI surface", () => {
    expect(canAccessPlavSkyAI("Admin")).toBe(false);
    expect(canAccessPlavSkyAI("Admin", "embedded")).toBe(false);
  });
});
