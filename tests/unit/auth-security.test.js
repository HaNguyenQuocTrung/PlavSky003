import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createDemoCredential,
  createEmailOtp,
  createLoginLockout,
  getPasswordRequirements,
  readRememberedEmail,
  verifyEmailOtp,
  verifyDemoCredential,
  writeRememberedEmail,
} from "../../src/domain/authDomain.js";

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

describe("authentication security helpers", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("remembers only a normalized email and clears it when disabled", () => {
    const storage = memoryStorage();
    expect(writeRememberedEmail("  User@Example.COM ", true, storage)).toBe(true);
    expect(readRememberedEmail(storage)).toBe("user@example.com");
    expect(writeRememberedEmail("user@example.com", false, storage)).toBe(true);
    expect(readRememberedEmail(storage)).toBe("");
  });

  it("locks after five failures and unlocks after sixty seconds", () => {
    const storage = memoryStorage();
    let now = 10_000;
    const lockout = createLoginLockout(storage, () => now);
    for (let attempt = 0; attempt < 4; attempt += 1) expect(lockout.fail("TEST@example.com").locked).toBe(false);
    expect(lockout.fail("test@example.com")).toMatchObject({ locked: true, remainingMs: 60_000 });
    now += 60_001;
    expect(lockout.status("test@example.com").locked).toBe(false);
    lockout.succeed("test@example.com");
    expect(lockout.status("test@example.com").failures).toBe(0);
  });

  it("checks six-digit OTP values and expiry", () => {
    const otp = createEmailOtp(() => 0.123456, () => 1_000);
    expect(otp.code).toBe("123456");
    expect(otp.resendAt - 1_000).toBe(30_000);
    expect(otp.expiresAt - 1_000).toBe(10 * 60_000);
    expect(verifyEmailOtp(otp, "123456", 2_000).valid).toBe(true);
    expect(verifyEmailOtp(otp, "000000", 2_000).reason).toBe("invalid");
    expect(verifyEmailOtp(otp, "123456", otp.expiresAt).reason).toBe("expired");
  });

  it("enforces the full password requirement checklist", () => {
    expect(getPasswordRequirements("Short1!").every((item) => item.met)).toBe(false);
    expect(getPasswordRequirements("Abc123!x").every((item) => item.met)).toBe(true);
    expect(getPasswordRequirements("Abc12!x").find((item) => item.id === "length")).toMatchObject({ label: "At least 8 characters", met: false });
    expect(getPasswordRequirements("Abc123!x", 12).find((item) => item.id === "length")).toMatchObject({ label: "At least 12 characters", met: false });
    expect(getPasswordRequirements("SecurePass123!").every((item) => item.met)).toBe(true);
  });

  it("stores only a salted credential verifier and validates it", async () => {
    const verifier = await createDemoCredential("SecurePass123!");
    expect(verifier).not.toContain("SecurePass123!");
    expect(await verifyDemoCredential(verifier, "SecurePass123!")).toBe(true);
    expect(await verifyDemoCredential(verifier, "incorrect")).toBe(false);
  });
});
