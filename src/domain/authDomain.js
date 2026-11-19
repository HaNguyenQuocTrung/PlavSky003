export const REMEMBERED_EMAIL_KEY = "plavsky_remembered_email";
export const LOCKOUT_THRESHOLD = 5;
export const LOCKOUT_DURATION_MS = 60_000;
export const OTP_TTL_MS = 10 * 60_000;
export const OTP_RESEND_COOLDOWN_MS = 30_000;

export const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

export function readRememberedEmail(storage = globalThis.localStorage) {
  try { return normalizeEmail(storage?.getItem(REMEMBERED_EMAIL_KEY)); }
  catch { return ""; }
}

export function writeRememberedEmail(email, remember, storage = globalThis.localStorage) {
  try {
    if (remember && normalizeEmail(email)) storage?.setItem(REMEMBERED_EMAIL_KEY, normalizeEmail(email));
    else storage?.removeItem(REMEMBERED_EMAIL_KEY);
    return true;
  } catch { return false; }
}

export function createLoginLockout(storage = globalThis.sessionStorage, now = () => Date.now()) {
  const keyFor = (email) => `plavsky_login_attempts:${normalizeEmail(email)}`;
  const read = (email) => {
    try { return JSON.parse(storage?.getItem(keyFor(email)) || "null") || { failures: 0, lockedUntil: 0 }; }
    catch { return { failures: 0, lockedUntil: 0 }; }
  };
  const write = (email, value) => { try { storage?.setItem(keyFor(email), JSON.stringify(value)); } catch { /* session storage may be disabled */ } };
  return {
    status(email) { const value = read(email); return { ...value, remainingMs: Math.max(0, value.lockedUntil - now()), locked: value.lockedUntil > now() }; },
    fail(email) {
      const current = read(email);
      const failures = current.lockedUntil > now() ? current.failures : current.lockedUntil > 0 ? 1 : current.failures + 1;
      const next = { failures, lockedUntil: failures >= LOCKOUT_THRESHOLD ? now() + LOCKOUT_DURATION_MS : 0 };
      write(email, next); return this.status(email);
    },
    succeed(email) { write(email, { failures: 0, lockedUntil: 0 }); },
  };
}

export function createCaptchaChallenge(random = Math.random) {
  const a = Math.floor(random() * 8) + 2;
  const b = Math.floor(random() * 8) + 2;
  return { prompt: `${a} + ${b}`, answer: String(a + b) };
}

export function validateCaptchaAnswer(challenge, answer) {
  return Boolean(challenge && String(answer).trim() === challenge.answer);
}

export function getPasswordRequirements(password) {
  return [
    { id: "length", label: "At least 12 characters", met: password.length >= 12 },
    { id: "lower", label: "A lowercase letter", met: /[a-z]/.test(password) },
    { id: "upper", label: "An uppercase letter", met: /[A-Z]/.test(password) },
    { id: "number", label: "A number", met: /\d/.test(password) },
    { id: "symbol", label: "A symbol", met: /[^A-Za-z0-9]/.test(password) },
  ];
}

const secureRandom = () => {
  if (!globalThis.crypto?.getRandomValues) throw new Error("Secure random generation is unavailable.");
  const value = new Uint32Array(1);
  globalThis.crypto.getRandomValues(value);
  return value[0] / 0x1_0000_0000;
};

export function createEmailOtp(random = secureRandom, now = () => Date.now()) {
  const code = String(Math.floor(random() * 1_000_000)).padStart(6, "0");
  return { code, expiresAt: now() + OTP_TTL_MS, resendAt: now() + OTP_RESEND_COOLDOWN_MS };
}

export function verifyEmailOtp(record, code, now = Date.now()) {
  if (!record || record.expiresAt <= now) return { valid: false, reason: "expired" };
  if (!/^\d{6}$/.test(String(code))) return { valid: false, reason: "invalid" };
  return { valid: String(code) === record.code, reason: String(code) === record.code ? null : "invalid" };
}

export async function createDemoCredential(password, cryptoProvider = globalThis.crypto) {
  if (!cryptoProvider?.subtle || !cryptoProvider?.getRandomValues) throw new Error("Secure browser cryptography is unavailable.");
  const saltBytes = cryptoProvider.getRandomValues(new Uint8Array(16));
  const salt = Array.from(saltBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const key = await cryptoProvider.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const digest = await cryptoProvider.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 120_000, hash: "SHA-256" }, key, 256);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return JSON.stringify({ salt, hash });
}

export async function verifyDemoCredential(record, password, cryptoProvider = globalThis.crypto) {
  try {
    const saved = typeof record === "string" ? JSON.parse(record) : record;
    if (!saved?.salt || !saved?.hash || !cryptoProvider?.subtle) return false;
    const key = await cryptoProvider.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const digest = await cryptoProvider.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(saved.salt), iterations: 120_000, hash: "SHA-256" }, key, 256);
    const candidate = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    if (candidate.length !== saved.hash.length) return false;
    let difference = 0;
    for (let index = 0; index < candidate.length; index += 1) difference |= candidate.charCodeAt(index) ^ saved.hash.charCodeAt(index);
    return difference === 0;
  } catch { return false; }
}
