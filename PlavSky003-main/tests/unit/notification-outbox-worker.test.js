import { afterEach, describe, expect, it, vi } from "vitest";

const { processPending } = vi.hoisted(() => ({ processPending: vi.fn() }));
vi.mock("../../backend/src/domains/notificationRecords.js", () => ({ processPendingNotificationOutbox: processPending }));
vi.mock("../../backend/src/lib/dynamo.js", () => ({ getDocumentClient: () => ({ send: vi.fn() }) }));

describe("notification outbox worker", () => {
  afterEach(() => { processPending.mockReset(); vi.restoreAllMocks(); });
  it("processes bounded pages and emits a structured summary", async () => {
    processPending.mockResolvedValue({ outcomes: [{ status: "processed", delivered: 4 }, { status: "pending", delivered: 2 }] });
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const { handler } = await import("../../backend/src/notificationOutboxWorker.js");
    const result = await handler({ Records: [{ messageId: "m1" }, { messageId: "m2" }] }, { awsRequestId: "req-1" });
    expect(processPending).toHaveBeenCalledTimes(2);
    expect(processPending).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ limit: 10, batchSize: 100, concurrency: 10 }));
    expect(result).toMatchObject({ triggerRecords: 2, events: 4, processed: 2, pending: 2, delivered: 12, requestId: "req-1" });
    expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({ message: "notification_outbox_batch_complete", dead: 0 });
  });
  it("rethrows processor errors so SQS retries and eventually dead-letters", async () => {
    processPending.mockRejectedValue(new Error("DynamoDB unavailable"));
    const { handler } = await import("../../backend/src/notificationOutboxWorker.js");
    await expect(handler({ Records: [{}] })).rejects.toThrow("DynamoDB unavailable");
  });
});

