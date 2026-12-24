#!/usr/bin/env node
import { createDocumentClient, ScanCommand, UpdateCommand } from "../backend/src/lib/dynamo.js";
import { pathToFileURL } from "node:url";

const TABLE = process.env.RECORDS_TABLE || "PlavSkyRecords";
const ENTITY_INDEXES = {
  CLASSROOM: { index: "AdminClassroomsIndex", partition: "adminClassroomPK", sort: "adminClassroomSK", value: "ADMIN#CLASSROOMS", sortValue: (item) => `${item.createdAt || item.updatedAt || "1970-01-01T00:00:00.000Z"}#${item.id || item.PK.slice("CLASSROOM#".length)}` },
  ASSIGNMENT: { index: "AdminAssignmentsIndex", partition: "adminAssignmentPK", sort: "adminAssignmentSK", value: "ADMIN#ASSIGNMENTS", sortValue: (item) => `${item.createdAt || item.updatedAt || "1970-01-01T00:00:00.000Z"}#${item.id || item.PK.slice("ASSIGNMENT#".length)}` },
  PARENT_CONNECTION: { index: "AdminParentConnectionsIndex", partition: "adminParentConnectionPK", sort: "adminParentConnectionSK", value: "ADMIN#PARENT_CONNECTIONS", sortValue: (item) => item.id || item.PK.match(/^PARENT#[^#]+#CONNECTION#(.+)$/)?.[1] || item.SK.slice("CONNECTION#".length) },
};

export function parseArgs(args) {
  const options = { dryRun: true, pageSize: 100, maxPages: 1000 };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--apply") options.dryRun = false;
    else if (arg === "--page-size") options.pageSize = Number(args[++index]);
    else if (arg === "--max-pages") options.maxPages = Number(args[++index]);
    else if (arg === "--help" || arg === "-h") options.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!Number.isInteger(options.pageSize) || options.pageSize < 1 || options.pageSize > 1000) throw new Error("--page-size must be an integer from 1 to 1000.");
  if (!Number.isInteger(options.maxPages) || options.maxPages < 1 || options.maxPages > 100000) throw new Error("--max-pages must be an integer from 1 to 100000.");
  return options;
}

export function computeGsiAttributes(item) {
  const config = ENTITY_INDEXES[item?.entityType];
  if (!config || typeof item.PK !== "string" || typeof item.SK !== "string") return null;
  return {
    [config.partition]: config.value,
    [config.sort]: config.sortValue(item),
  };
}

export async function runBackfill(documentClient, { dryRun = true, pageSize = 100, maxPages = 1000, tableName = TABLE, log = console.log } = {}) {
  const summary = { mode: dryRun ? "dry-run" : "apply", tableName, scanned: 0, eligible: 0, alreadyIndexed: 0, missing: 0, updated: 0, pages: 0, byType: {} };
  for (const entityType of Object.keys(ENTITY_INDEXES)) {
    let cursor;
    do {
      if (summary.pages >= maxPages) throw new Error(`Backfill stopped at the ${maxPages}-page safety limit; rerun to continue from the beginning after review.`);
      const page = await documentClient.send(new ScanCommand({
        TableName: tableName,
        Limit: pageSize,
        FilterExpression: "entityType = :entityType",
        ExpressionAttributeValues: { ":entityType": entityType },
        ...(cursor ? { ExclusiveStartKey: cursor } : {}),
      }));
      summary.pages += 1;
      for (const item of page.Items ?? []) {
        summary.scanned += 1;
        const attributes = computeGsiAttributes(item);
        if (!attributes) continue;
        summary.eligible += 1;
        const missing = Object.entries(attributes).filter(([key]) => item[key] === undefined || item[key] === null || item[key] === "");
        if (!missing.length) { summary.alreadyIndexed += 1; continue; }
        summary.missing += 1;
        summary.byType[entityType] = (summary.byType[entityType] ?? 0) + 1;
        if (!dryRun) {
          const names = Object.fromEntries(missing.map(([key], index) => [`#g${index}`, key]));
          const values = Object.fromEntries(missing.map(([key, value], index) => [`:v${index}`, value]));
          const set = missing.map(([,], index) => `#g${index} = :v${index}`).join(", ");
          const absent = missing.map(([,], index) => `attribute_not_exists(#g${index})`).join(" AND ");
          try {
            await documentClient.send(new UpdateCommand({
              TableName: tableName, Key: { PK: item.PK, SK: item.SK },
              UpdateExpression: `SET ${set}`, ConditionExpression: absent,
              ExpressionAttributeNames: names, ExpressionAttributeValues: values,
            }));
            summary.updated += 1;
          } catch (error) {
            if (error?.name !== "ConditionalCheckFailedException") throw error;
            summary.alreadyIndexed += 1;
          }
        }
      }
      cursor = page.LastEvaluatedKey;
    } while (cursor);
  }
  log(JSON.stringify(summary, null, 2));
  return summary;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log("Usage: node scripts/backfill-admin-gsis.mjs [--dry-run|--apply] [--page-size 100] [--max-pages 1000]");
    return;
  }
  await runBackfill(createDocumentClient(), options);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error(`Admin GSI backfill failed: ${error.message}`); process.exitCode = 1; });
}

