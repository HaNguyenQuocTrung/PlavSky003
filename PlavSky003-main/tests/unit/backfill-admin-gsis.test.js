import { describe, expect, it, vi } from "vitest";
import { runBackfill, computeGsiAttributes, parseArgs } from "../../scripts/backfill-admin-gsis.mjs";

const legacy = [
  { PK: "CLASSROOM#c1", SK: "META", entityType: "CLASSROOM", id: "c1", createdAt: "2026-01-01T00:00:00.000Z" },
  { PK: "ASSIGNMENT#a1", SK: "META", entityType: "ASSIGNMENT", id: "a1", createdAt: "2026-02-01T00:00:00.000Z" },
  { PK: "PARENT#p1", SK: "CONNECTION#pc1", entityType: "PARENT_CONNECTION", id: "pc1" },
];

describe("Admin GSI backfill", () => {
  it("defaults to dry-run and validates bounded scan arguments", () => {
    expect(parseArgs([])).toMatchObject({ dryRun: true, pageSize: 100, maxPages: 1000 });
    expect(parseArgs(["--apply", "--page-size", "20", "--max-pages", "3"])).toMatchObject({ dryRun: false, pageSize: 20, maxPages: 3 });
    expect(() => parseArgs(["--page-size", "0"])).toThrow();
  });
  it("computes the exact sparse index keys for each supported record type", () => {
    expect(computeGsiAttributes(legacy[0])).toEqual({ adminClassroomPK: "ADMIN#CLASSROOMS", adminClassroomSK: "2026-01-01T00:00:00.000Z#c1" });
    expect(computeGsiAttributes(legacy[1])).toEqual({ adminAssignmentPK: "ADMIN#ASSIGNMENTS", adminAssignmentSK: "2026-02-01T00:00:00.000Z#a1" });
    expect(computeGsiAttributes(legacy[2])).toEqual({ adminParentConnectionPK: "ADMIN#PARENT_CONNECTIONS", adminParentConnectionSK: "pc1" });
  });
  it("dry-run scans bounded pages and performs zero writes", async () => {
    const send = vi.fn(async (command) => ({ Items: legacy.filter((item) => item.entityType === command.input.ExpressionAttributeValues[":entityType"]) }));
    const result = await runBackfill({ send }, { dryRun: true, pageSize: 2, log: () => {} });
    expect(send).toHaveBeenCalledTimes(3);
    expect(send.mock.calls.every(([command]) => command.constructor.name === "ScanCommand")).toBe(true);
    expect(result).toMatchObject({ scanned: 3, eligible: 3, missing: 3, updated: 0, mode: "dry-run" });
  });
  it("apply conditionally updates only missing keys and remains idempotent", async () => {
    const send = vi.fn(async (command) => {
      if (command.constructor.name === "ScanCommand") return { Items: [legacy.find((item) => item.entityType === command.input.ExpressionAttributeValues[":entityType"])].filter(Boolean) };
      return {};
    });
    const client = { send };
    const first = await runBackfill(client, { dryRun: false, log: () => {} });
    expect(first.updated).toBe(3);
    const writes = send.mock.calls.filter(([command]) => command.constructor.name === "UpdateCommand");
    expect(writes).toHaveLength(3);
    expect(writes[0][0].input.ConditionExpression).toContain("attribute_not_exists");
    expect(Object.values(writes[0][0].input.ExpressionAttributeNames)).toContain("adminClassroomPK");
  });
  it("treats a concurrent conditional update as an idempotent skip", async () => {
    const send = vi.fn(async (command) => {
      if (command.constructor.name === "ScanCommand") return { Items: [legacy.find((item) => item.entityType === command.input.ExpressionAttributeValues[":entityType"])].filter(Boolean) };
      throw Object.assign(new Error("already updated"), { name: "ConditionalCheckFailedException" });
    });
    const result = await runBackfill({ send }, { dryRun: false, log: () => {} });
    expect(result.updated).toBe(0);
    expect(result.alreadyIndexed).toBe(3);
  });
});

