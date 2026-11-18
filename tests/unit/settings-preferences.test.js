import { describe, expect, it, vi } from "vitest";
import {
  readSettingsPreferences,
  resolveTheme,
  validateSettingsPreferences,
} from "../../src/context/SettingsContext.jsx";

describe("global settings preferences", () => {
  it("accepts only the supported version and preference values", () => {
    expect(validateSettingsPreferences({ schemaVersion: 1, language: "VI", theme: "auto" })).toEqual({
      schemaVersion: 1,
      language: "VI",
      theme: "auto",
    });
    expect(validateSettingsPreferences({ schemaVersion: 2, language: "VI", theme: "dark" })).toBeNull();
    expect(validateSettingsPreferences({ schemaVersion: 1, language: "FR", theme: "dark" })).toBeNull();
    expect(validateSettingsPreferences({ schemaVersion: 1, language: "EN", theme: "system" })).toBeNull();
    expect(validateSettingsPreferences([])).toBeNull();
  });

  it("loads safe defaults when storage is empty, malformed, or unavailable", () => {
    const emptyStorage = { getItem: vi.fn(() => null) };
    expect(readSettingsPreferences(emptyStorage)).toEqual({ schemaVersion: 1, language: "EN", theme: "dark" });
    const malformedStorage = { getItem: () => "{broken" };
    expect(readSettingsPreferences(malformedStorage)).toEqual({ schemaVersion: 1, language: "EN", theme: "dark" });
    const failingStorage = { getItem: () => { throw new Error("blocked"); } };
    expect(readSettingsPreferences(failingStorage)).toEqual({ schemaVersion: 1, language: "EN", theme: "dark" });
  });

  it("resolves Auto to the current operating-system preference", () => {
    expect(resolveTheme("auto", true)).toBe("dark");
    expect(resolveTheme("auto", false)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
  });
});
