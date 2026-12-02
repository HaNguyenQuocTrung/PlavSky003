export const ROLES = Object.freeze(["Student", "Teacher", "Parent", "Admin"]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STUDENT_ID_PATTERN = /^PPSE\d{6}$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class ValidationError extends Error {
  constructor(message, field) {
    super(message);
    this.name = "ValidationError";
    this.code = "VALIDATION_ERROR";
    this.statusCode = 400;
    if (field) this.field = field;
  }
}

export function isIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateIsoDate(value, field = "date") {
  if (!isIsoDate(value)) throw new ValidationError(`${field} must be a valid ISO date (YYYY-MM-DD).`, field);
  return value;
}

export function validateGoalDeadline(value, { now = new Date(), allowToday = true } = {}) {
  validateIsoDate(value, "deadline");
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const deadline = new Date(`${value}T00:00:00.000Z`);
  if (deadline < today || (!allowToday && deadline.getTime() === today.getTime())) {
    throw new ValidationError("Goal deadline must not be in the past.", "deadline");
  }
  return value;
}

export function validateRole(value) {
  if (!ROLES.includes(value)) throw new ValidationError("role must be Student, Teacher, Parent, or Admin.", "role");
  return value;
}

export function validateEmail(value) {
  if (typeof value !== "string" || !EMAIL_PATTERN.test(value) || value.length > 254) {
    throw new ValidationError("email must be a valid email address.", "email");
  }
  return value.trim().toLowerCase();
}

export function validateStudentId(value) {
  if (typeof value !== "string" || !STUDENT_ID_PATTERN.test(value)) {
    throw new ValidationError("studentId must match PPSEYYNNNN.", "studentId");
  }
  return value;
}

const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const SECRET_KEYS = /^(answerkey|answerindex|correctanswer|correctanswers|correctoption|correctoptionid|correctindex|expectedanswer|expectedanswers|iscorrect|solution|explanationkey)$/i;

export function sanitizePayload(value, {
  maxDepth = 12,
  maxStringLength = 10000,
  maxArrayLength = 500,
  maxObjectKeys = 200,
  maxKeyLength = 100,
} = {}) {
  function visit(input, depth) {
    if (depth > maxDepth) throw new ValidationError("Payload exceeds the maximum nesting depth.");
    if (input === null || typeof input === "boolean") return input;
    if (typeof input === "number") {
      if (!Number.isFinite(input)) throw new ValidationError("Payload contains a non-finite number.");
      return input;
    }
    if (typeof input === "string") {
      if (input.length > maxStringLength) throw new ValidationError("Payload contains an oversized string.");
      return input;
    }
    if (Array.isArray(input)) {
      if (input.length > maxArrayLength) throw new ValidationError("Payload contains an oversized array.");
      return input.map((item) => visit(item, depth + 1));
    }
    if (typeof input !== "object" || Object.getPrototypeOf(input) !== Object.prototype) {
      throw new ValidationError("Payload must contain only plain JSON values.");
    }
    const output = {};
    const entries = Object.entries(input);
    if (entries.length > maxObjectKeys) throw new ValidationError("Payload contains too many object properties.");
    for (const [key, child] of entries) {
      if (key.length > maxKeyLength) throw new ValidationError("Payload contains an oversized property name.");
      if (FORBIDDEN_KEYS.has(key)) throw new ValidationError(`Payload contains a forbidden key: ${key}.`);
      output[key] = visit(child, depth + 1);
    }
    return output;
  }
  return visit(value, 0);
}

export function redactAnswerKeys(value) {
  if (Array.isArray(value)) return value.map(redactAnswerKeys);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !SECRET_KEYS.test(key.replace(/[_-]/g, "")))
    .map(([key, child]) => [key, redactAnswerKeys(child)]));
}

export function validatePaginationLimit(value, { defaultValue = 25, max = 100 } = {}) {
  if (value === undefined || value === null || value === "") return defaultValue;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    throw new ValidationError(`limit must be an integer between 1 and ${max}.`, "limit");
  }
  return parsed;
}
