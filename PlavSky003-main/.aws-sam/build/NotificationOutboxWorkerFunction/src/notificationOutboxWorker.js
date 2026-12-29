import { processPendingNotificationOutbox } from "./domains/notificationRecords.js";
import { getDocumentClient } from "./lib/dynamo.js";

const MAX_EVENTS = 25;

/** SQS-triggered wrapper. A failed batch is rethrown so SQS retry/DLQ policy applies. */
export async function handler(event = {}, context = {}) {
  const startedAt = Date.now();
  const client = getDocumentClient();
  const records = Array.isArray(event.Records) ? event.Records : [{}];
  if (records.length > MAX_EVENTS) throw new Error(`Outbox worker received ${records.length} records; maximum is ${MAX_EVENTS}.`);
  try {
    const results = [];
    for (const record of records) {
      const result = await processPendingNotificationOutbox(client, { limit: 10, batchSize: 100, concurrency: 10 });
      results.push(result);
    }
    const outcomes = results.flatMap((result) => result.outcomes);
    const summary = {
      requestId: context.awsRequestId ?? null,
      triggerRecords: records.length,
      events: outcomes.length,
      processed: outcomes.filter((item) => item.status === "processed").length,
      pending: outcomes.filter((item) => item.status === "pending").length,
      dead: outcomes.filter((item) => item.status === "dead").length,
      delivered: outcomes.reduce((total, item) => total + (item.delivered ?? 0), 0),
      durationMs: Date.now() - startedAt,
    };
    console.info(JSON.stringify({ level: "info", message: "notification_outbox_batch_complete", ...summary }));
    return summary;
  } catch (error) {
    console.error(JSON.stringify({ level: "error", message: "notification_outbox_batch_failed", requestId: context.awsRequestId ?? null, durationMs: Date.now() - startedAt, error: String(error?.message ?? error).slice(0, 500) }));
    throw error;
  }
}

