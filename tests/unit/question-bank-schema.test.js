import { describe, expect, it } from "vitest";
import { validateAndDedupeQuestions, validateQuestionRecord, questionContentHash } from "../../backend/src/domains/questionSchema.js";
import { handleQuestionsRoute } from "../../backend/src/domains/questions.js";
import { QueryCommand } from "../../backend/node_modules/@aws-sdk/lib-dynamodb/dist-cjs/index.js";

const valid = { title: "Add", prompt: "2+3?", type: "multiple-choice", options: ["5", "6"], answer: "5", subject: "Math", grade: "2", topic: "Addition", difficulty: "Easy", locale: "EN" };
describe("System Question Bank schema", () => {
  it("validates required fields, locale, and objective answers", () => {
    expect(() => validateQuestionRecord(valid)).not.toThrow();
    expect(() => validateQuestionRecord({ ...valid, locale: "FR" })).toThrow(/locale must be EN or VI/);
    expect(() => validateQuestionRecord({ ...valid, answer: "" })).toThrow(/answer is required/);
  });
  it("deduplicates records by canonical content hash", () => {
    const result = validateAndDedupeQuestions([valid, { ...valid }]);
    expect(result.questions).toHaveLength(1);
    expect(result.duplicates).toHaveLength(1);
    expect(result.questions[0].contentHash).toBe(questionContentHash(valid));
  });
  it("accepts programming subjects and topics as ordinary first-class fields", () => {
    const coding = { ...valid, subject: "Python Programming", topic: "Loops and iteration" };
    expect(validateQuestionRecord(coding)).toMatchObject({ subject: "Python Programming", topic: "Loops and iteration" });
  });
  it("queries the System Bank through the existing user records index with pagination", async () => {
    const send = async (command) => {
      expect(command).toBeInstanceOf(QueryCommand);
      expect(command.input.ExpressionAttributeValues[":pk"]).toBe("SYSTEM#QUESTIONBANK");
      expect(command.input.Limit).toBe(10);
      return { Items: [{ id: "q", scope: "system", status: "active", locale: "EN", grade: "2", subject: "Math" }], LastEvaluatedKey: { PK: "QUESTION#q", SK: "META" } };
    };
    const response = await handleQuestionsRoute({ method: "GET", path: "/api/v1/questions", claims: { sub: "t1" }, account: { role: "Teacher", cognitoSub: "t1" }, documentClient: { send }, query: { scope: "system", limit: "10", grade: "2", subject: "Math" } });
    expect(JSON.parse(response.body).data).toHaveLength(1);
    expect(JSON.parse(response.body).meta.nextCursor).toBeTruthy();
  });
  it("lets Students read only active System Bank questions and filters by locale", async () => {
    const send = async () => ({ Items: [
      { id: "en", scope: "system", status: "active", locale: "EN" },
      { id: "vi", scope: "system", status: "active", locale: "VI" },
      { id: "pending", scope: "system", status: "pending_review", locale: "EN" },
    ] });
    const response = await handleQuestionsRoute({ method: "GET", path: "/api/v1/questions", claims: { sub: "s1" }, account: { role: "Student", cognitoSub: "s1" }, documentClient: { send }, query: { scope: "system", locale: "VI" } });
    expect(JSON.parse(response.body).data.map((item) => item.id)).toEqual(["vi"]);
    const denied = await handleQuestionsRoute({ method: "POST", path: "/api/v1/questions", claims: { sub: "s1" }, account: { role: "Student", cognitoSub: "s1" }, documentClient: { send }, body: valid });
    expect(denied.statusCode).toBe(403);
  });
  it("persists Teacher System Bank submissions as pending review with a content hash", async () => {
    let transaction;
    const response = await handleQuestionsRoute({ method: "POST", path: "/api/v1/questions", claims: { sub: "t1" }, account: { role: "Teacher", cognitoSub: "t1" }, documentClient: { send: async (command) => { transaction = command.input; return {}; } }, body: { ...valid, scope: "system" } });
    expect(response.statusCode).toBe(201);
    expect(transaction.TransactItems[0].Put.Item).toMatchObject({ scope: "system", status: "pending_review", userPK: "USER#t1", contentHash: questionContentHash(valid) });
  });
});
