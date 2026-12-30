#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { DynamoDBClient } from "../backend/node_modules/@aws-sdk/client-dynamodb/dist-cjs/index.js";
import { DynamoDBDocumentClient, BatchWriteCommand, QueryCommand, ScanCommand, GetCommand, PutCommand } from "../backend/node_modules/@aws-sdk/lib-dynamodb/dist-cjs/index.js";
import { validateAndDedupeQuestions } from "../backend/src/domains/questionSchema.js";

const SNAPSHOT_FIELDS = ["title", "type", "prompt", "options", "answer", "explanation", "points", "tags", "difficulty", "subject", "topic", "level", "grade", "skill", "locale"];
export function systemQuestionSnapshot(meta) {
  return Object.fromEntries(SNAPSHOT_FIELDS.filter((key) => meta[key] !== undefined).map((key) => [key, meta[key]]));
}

export async function backfillSystemVersions({ client, tableName, execute = false }) {
  const questions = [];
  let lastEvaluatedKey;
  do {
    const page = await client.send(new ScanCommand({ TableName: tableName,
      FilterExpression: "SK = :meta AND (ownerSub = :seed OR #scope = :system)",
      ExpressionAttributeNames: { "#scope": "scope" },
      ExpressionAttributeValues: { ":meta": "META", ":seed": "SYSTEM_SEED", ":system": "system" },
      ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {}) }));
    questions.push(...(page.Items || []));
    lastEvaluatedKey = page.LastEvaluatedKey;
  } while (lastEvaluatedKey);
  let missing = 0;
  for (const question of questions) {
    if (!question.PK?.startsWith("QUESTION#")) continue;
    const version = Number.isInteger(question.currentVersion) && question.currentVersion > 0 ? question.currentVersion : 1;
    const key = { PK: question.PK, SK: `VERSION#${String(version).padStart(6, "0")}` };
    const existing = await client.send(new GetCommand({ TableName: tableName, Key: key, ConsistentRead: true }));
    if (existing.Item) continue;
    missing += 1;
    if (!execute) continue;
    const item = { ...key, entityType: "QUESTION_VERSION", questionId: question.id || question.PK.slice("QUESTION#".length), version,
      createdAt: question.updatedAt || question.createdAt || new Date().toISOString(), createdBy: question.ownerSub || "SYSTEM_SEED",
      snapshot: systemQuestionSnapshot(question) };
    try {
      await client.send(new PutCommand({ TableName: tableName, Item: item, ConditionExpression: "attribute_not_exists(PK)" }));
    } catch (error) {
      if (error?.name !== "ConditionalCheckFailedException") throw error;
    }
  }
  return { scanned: questions.length, missing, dryRun: !execute };
}

async function main() {
const args = process.argv.slice(2);
const file = args.find((arg) => !arg.startsWith("--"));
const dryRun = args.includes("--dry-run");
const deleteSeeds = args.includes("--delete-system-seed");
const executeDelete = args.includes("--execute");
if (args.includes("--backfill-system-versions")) {
  if (file || deleteSeeds) throw new Error("Use --backfill-system-versions by itself, with optional --execute.");
  if (dryRun && executeDelete) throw new Error("Choose either --dry-run or --execute.");
  const tableName = process.env.RECORDS_TABLE;
  if (!tableName) throw new Error("Set RECORDS_TABLE before checking or backfilling System Bank versions.");
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: process.env.AWS_REGION || "ap-southeast-2" }));
  const result = await backfillSystemVersions({ client, tableName, execute: executeDelete });
  console.log(JSON.stringify(result, null, 2));
  console.log(result.dryRun ? "No records changed. Add --execute to write missing immutable versions." : `Backfilled ${result.missing} missing System Bank versions.`);
  return;
}
if (deleteSeeds) {
  if (file) throw new Error("Do not pass a seed file with --delete-system-seed.");
  if (dryRun && executeDelete) throw new Error("Choose either --dry-run or --execute.");
  const tableName = process.env.RECORDS_TABLE;
  if (!tableName) throw new Error("Set RECORDS_TABLE before checking or deleting seed data.");
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: process.env.AWS_REGION || "ap-southeast-2" }));
  const matches = [];
  let lastEvaluatedKey;
  do {
    const page = await client.send(new QueryCommand({ TableName: tableName, IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": "SYSTEM#QUESTIONBANK", ":prefix": "QUESTION#" }, ProjectionExpression: "PK, SK, ownerSub", ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {}) }));
    matches.push(...(page.Items || []).filter((item) => item.ownerSub === "SYSTEM_SEED"));
    lastEvaluatedKey = page.LastEvaluatedKey;
  } while (lastEvaluatedKey);
  console.log(JSON.stringify({ systemSeedRecords: matches.length, dryRun: !executeDelete }, null, 2));
  if (!executeDelete) {
    console.log("No records changed. Add --execute to delete only records owned by SYSTEM_SEED.");
    process.exit(0);
  }
  for (let offset = 0; offset < matches.length; offset += 25) {
    const requests = matches.slice(offset, offset + 25).map(({ PK, SK }) => ({ DeleteRequest: { Key: { PK, SK } } }));
    let pending = requests;
    let attempt = 0;
    while (pending.length) {
      const result = await client.send(new BatchWriteCommand({ RequestItems: { [tableName]: pending } }));
      pending = result.UnprocessedItems?.[tableName] || [];
      if (!pending.length) break;
      if (++attempt > 8) throw new Error(`DynamoDB left ${pending.length} seed deletes unprocessed after retries.`);
      await new Promise((resolve) => setTimeout(resolve, Math.min(250 * (2 ** attempt), 8000)));
    }
  }
  console.log(`Deleted ${matches.length} SYSTEM_SEED records from ${tableName}.`);
  process.exit(0);
}
if (!file) throw new Error("Usage: node scripts/seed-questions.mjs <questions.json|jsonl> [--dry-run] | --delete-system-seed [--execute]");
const raw = await readFile(file, "utf8");
const records = file.endsWith(".jsonl")
  ? raw.split(/\r?\n/).filter((line) => line.trim()).map((line, i) => { try { return JSON.parse(line); } catch { throw new Error(`Invalid JSONL at line ${i + 1}.`); } })
  : JSON.parse(raw);
const { questions, duplicates } = validateAndDedupeQuestions(records);
console.log(JSON.stringify({ valid: questions.length, duplicates: duplicates.length, dryRun }, null, 2));
if (dryRun) process.exit(0);
const tableName = process.env.RECORDS_TABLE;
if (!tableName) throw new Error("Set RECORDS_TABLE before writing seed data.");
const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: process.env.AWS_REGION || "ap-southeast-2" }));
const existingHashes = new Set();
let lastEvaluatedKey;
do {
  const page = await client.send(new QueryCommand({ TableName: tableName, IndexName: "UserRecordsIndex", KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)", ExpressionAttributeValues: { ":pk": "SYSTEM#QUESTIONBANK", ":prefix": "QUESTION#" }, ProjectionExpression: "contentHash", ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {}) }));
  for (const item of page.Items || []) if (item.contentHash) existingHashes.add(item.contentHash);
  lastEvaluatedKey = page.LastEvaluatedKey;
} while (lastEvaluatedKey);
const toWrite = questions.filter((question) => !existingHashes.has(question.contentHash));
console.log(`Skipped ${questions.length - toWrite.length} questions already in the System Bank.`);
const now = new Date().toISOString();
const items = toWrite.map((question) => {
  const id = randomUUID();
  return { PK: `QUESTION#${id}`, SK: "META", entityType: "QUESTION", id, ownerSub: "SYSTEM_SEED", authorSub: "SYSTEM_SEED", scope: "system", userPK: "SYSTEM#QUESTIONBANK", userSK: `QUESTION#${now}#${id}`, status: "active", currentVersion: 1, createdAt: now, updatedAt: now, ...question };
});
for (let offset = 0; offset < items.length; offset += 25) {
  let pending = items.slice(offset, offset + 25).map((Item) => ({ PutRequest: { Item } }));
  let attempt = 0;
  while (pending.length) {
    const result = await client.send(new BatchWriteCommand({ RequestItems: { [tableName]: pending } }));
    pending = result.UnprocessedItems?.[tableName] || [];
    if (!pending.length) break;
    attempt += 1;
    if (attempt > 8) throw new Error(`DynamoDB left ${pending.length} seed items unprocessed after retries.`);
    await new Promise((resolve) => setTimeout(resolve, Math.min(250 * (2 ** attempt), 8000)));
  }
}
console.log(`Wrote ${items.length} questions to ${tableName}.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
