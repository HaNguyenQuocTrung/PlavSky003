import { describe, expect, it, vi } from "vitest";
import { backfillSystemVersions } from "../../scripts/seed-questions.mjs";

const meta = { PK: "QUESTION#seed-1", SK: "META", id: "seed-1", ownerSub: "SYSTEM_SEED", scope: "system", currentVersion: 1,
  title: "Variables", prompt: "What is a variable?", type: "multiple-choice", options: ["A", "B"], answer: "A", points: 1 };

describe("System Bank version backfill", () => {
  it("dry-runs by default and does not write missing versions", async () => {
    const client = { send: vi.fn(async (command) => command.constructor.name === "ScanCommand" ? { Items: [meta] } : { Item: undefined }) };
    await expect(backfillSystemVersions({ client, tableName: "records" })).resolves.toEqual({ scanned: 1, missing: 1, dryRun: true });
    expect(client.send.mock.calls.some(([command]) => command.constructor.name === "PutCommand")).toBe(false);
    const scan = client.send.mock.calls.map(([command]) => command).find((command) => command.constructor.name === "ScanCommand");
    expect(scan.input.FilterExpression).toContain("#scope = :system");
    expect(scan.input.ExpressionAttributeNames).toEqual({ "#scope": "scope" });
  });

  it("writes an immutable padded VERSION record only when execute is enabled", async () => {
    const client = { send: vi.fn(async (command) => command.constructor.name === "ScanCommand" ? { Items: [meta] } : { Item: undefined }) };
    await expect(backfillSystemVersions({ client, tableName: "records", execute: true })).resolves.toEqual({ scanned: 1, missing: 1, dryRun: false });
    const put = client.send.mock.calls.map(([command]) => command).find((command) => command.constructor.name === "PutCommand");
    expect(put.input.Item).toMatchObject({ PK: "QUESTION#seed-1", SK: "VERSION#000001", version: 1, snapshot: { title: "Variables", prompt: "What is a variable?", answer: "A" } });
    expect(put.input.ConditionExpression).toBe("attribute_not_exists(PK)");
  });
});
