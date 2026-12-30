import { createHash } from "node:crypto";
import { ValidationError } from "../lib/validation.js";

export const QUESTION_TYPES = Object.freeze(["multiple-choice", "true-false", "short-answer", "essay"]);
export function canonicalQuestionContent(question) {
  const stable = { title: question.title, prompt: question.prompt, type: question.type,
    options: question.options ?? [], answer: question.answer ?? null, explanation: question.explanation ?? "",
    grade: question.grade ?? question.level ?? "", subject: question.subject ?? "", topic: question.topic ?? "",
    difficulty: question.difficulty ?? "", locale: question.locale ?? "EN" };
  return JSON.stringify(stable, Object.keys(stable).sort());
}
export function questionContentHash(question) {
  return createHash("sha256").update(canonicalQuestionContent(question)).digest("hex");
}
export function validateQuestionRecord(input, { partial = false } = {}) {
  const fields = ["title", "type", "prompt", "options", "answer", "explanation", "points", "tags", "difficulty", "subject", "topic", "level", "grade", "skill", "locale"];
  const extra = Object.keys(input).find((key) => !fields.includes(key));
  if (extra) throw new ValidationError(`Unsupported question field: ${extra}.`);
  const required = (key, valid, message) => { if ((!partial || input[key] !== undefined) && !valid(input[key])) throw new ValidationError(message, key); };
  required("title", (v) => typeof v === "string" && !!v.trim() && v.length <= 180, "title must contain 1 to 180 characters.");
  required("prompt", (v) => typeof v === "string" && !!v.trim() && v.length <= 10000, "prompt is required and must be at most 10,000 characters.");
  required("type", (v) => QUESTION_TYPES.includes(v), "type is not supported.");
  if (input.type === "multiple-choice" && (!Array.isArray(input.options) || input.options.length < 2)) throw new ValidationError("Multiple-choice questions require at least two options.", "options");
  if (input.options !== undefined && (!Array.isArray(input.options) || input.options.length > 20 || input.options.some((v) => typeof v !== "string" || !v.trim()))) throw new ValidationError("options must be an array of up to 20 non-empty strings.", "options");
  if ((!partial || input.answer !== undefined) && ["multiple-choice", "true-false", "short-answer"].includes(input.type) && (input.answer === undefined || input.answer === null || input.answer === "")) throw new ValidationError("An answer is required for objective questions.", "answer");
  if (input.points !== undefined && (!Number.isFinite(input.points) || input.points <= 0 || input.points > 1000)) throw new ValidationError("points must be between 0 and 1000.", "points");
  for (const field of ["subject", "topic", "level", "grade", "skill", "difficulty"]) if (input[field] !== undefined && (typeof input[field] !== "string" || input[field].length > 120)) throw new ValidationError(`${field} must be a string up to 120 characters.`, field);
  if (input.locale !== undefined && !["EN", "VI"].includes(input.locale)) throw new ValidationError("locale must be EN or VI.", "locale");
  return input;
}
export function validateAndDedupeQuestions(items) {
  if (!Array.isArray(items)) throw new ValidationError("Question seed must be an array.");
  const seen = new Set(); const questions = []; const duplicates = [];
  for (const [index, item] of items.entries()) {
    try { validateQuestionRecord(item); } catch (error) { throw new ValidationError(`Question ${index + 1}: ${error.message}`, error.field); }
    const contentHash = questionContentHash(item);
    if (seen.has(contentHash)) { duplicates.push({ index, contentHash }); continue; }
    seen.add(contentHash); questions.push({ ...item, contentHash });
  }
  return { questions, duplicates };
}
