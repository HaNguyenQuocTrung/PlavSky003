import { describe, expect, it } from "vitest";
import { isValidRegistrationPassword } from "../../server/passwordPolicy.js";

describe("local backend registration password policy", () => {
  it("accepts the 8-character minimum and rejects shorter passwords", () => {
    expect(isValidRegistrationPassword("Abc123!x")).toBe(true);
    expect(isValidRegistrationPassword("Abc12!x")).toBe(false);
  });

  it("preserves the existing letter, number, and maximum-length requirements", () => {
    expect(isValidRegistrationPassword("12345678")).toBe(false);
    expect(isValidRegistrationPassword("abcdefgh")).toBe(false);
    expect(isValidRegistrationPassword(`Abc123!${"x".repeat(194)}`)).toBe(false);
  });
});
