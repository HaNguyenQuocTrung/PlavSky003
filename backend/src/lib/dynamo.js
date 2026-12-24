import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { validatePaginationLimit } from "./validation.js";

export { ScanCommand, UpdateCommand };

let sharedClient;
export function createDocumentClient({ region = process.env.AWS_REGION, endpoint, clientConfig = {} } = {}) {
  const client = new DynamoDBClient({ ...clientConfig, ...(region ? { region } : {}), ...(endpoint ? { endpoint } : {}) });
  return DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
}
export function getDocumentClient(options) {
  sharedClient ??= createDocumentClient(options);
  return sharedClient;
}
export function resetDocumentClientForTests() { sharedClient = undefined; }

export function createDynamoRepository({ documentClient = getDocumentClient(), tableName }) {
  if (!tableName) throw new TypeError("tableName is required.");
  return Object.freeze({
    get: (Key, options = {}) => documentClient.send(new GetCommand({ TableName: tableName, Key, ...options })),
    put: (Item, options = {}) => documentClient.send(new PutCommand({ TableName: tableName, Item, ...options })),
    update: (Key, UpdateExpression, ExpressionAttributeValues, options = {}) => documentClient.send(new UpdateCommand({
      TableName: tableName, Key, UpdateExpression, ExpressionAttributeValues, ...options,
    })),
    transactWrite: (TransactItems, options = {}) => documentClient.send(new TransactWriteCommand({ TransactItems, ...options })),
    query: (options = {}) => documentClient.send(new QueryCommand({ TableName: tableName, ...options })),
  });
}

export async function transactWrite(documentClient, TransactItems, options = {}) {
  if (!Array.isArray(TransactItems) || TransactItems.length === 0 || TransactItems.length > 100) {
    throw new TypeError("TransactWrite requires between 1 and 100 transaction items.");
  }
  return documentClient.send(new TransactWriteCommand({ TransactItems, ...options }));
}

export async function putIfAbsent(documentClient, { tableName, item, condition = "attribute_not_exists(PK)" }) {
  return documentClient.send(new PutCommand({
    TableName: tableName,
    Item: item,
    ConditionExpression: condition,
  }));
}

export async function updateIfExists(documentClient, { tableName, key, updateExpression, expressionAttributeValues, condition = "attribute_exists(PK)", expressionAttributeNames }) {
  return documentClient.send(new UpdateCommand({
    TableName: tableName,
    Key: key,
    UpdateExpression: updateExpression,
    ConditionExpression: condition,
    ExpressionAttributeValues: expressionAttributeValues,
    ...(expressionAttributeNames ? { ExpressionAttributeNames: expressionAttributeNames } : {}),
    ReturnValues: "ALL_NEW",
  }));
}

export async function queryAllPages(documentClient, params, { maxPages = 100 } = {}) {
  const items = [];
  let lastEvaluatedKey;
  let pages = 0;
  do {
    if (pages >= maxPages) throw new Error(`Pagination exceeded the ${maxPages}-page safety limit.`);
    const result = await documentClient.send(new QueryCommand({
      ...params,
      ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {}),
    }));
    items.push(...(result.Items ?? []));
    lastEvaluatedKey = result.LastEvaluatedKey;
    pages += 1;
  } while (lastEvaluatedKey);
  return { items, pages, lastEvaluatedKey: undefined };
}

export function encodeCursor(lastEvaluatedKey) {
  if (!lastEvaluatedKey) return undefined;
  return Buffer.from(JSON.stringify(lastEvaluatedKey)).toString("base64url");
}
export function decodeCursor(cursor) {
  if (!cursor) return undefined;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid cursor shape");
    return parsed;
  } catch {
    const error = new Error("The pagination cursor is invalid.");
    error.code = "INVALID_CURSOR";
    error.statusCode = 400;
    throw error;
  }
}

export async function queryPage(documentClient, params, { cursor, limit = 25 } = {}) {
  const safeLimit = validatePaginationLimit(limit);
  const result = await documentClient.send(new QueryCommand({
    ...params,
    Limit: safeLimit,
    ...(cursor ? { ExclusiveStartKey: decodeCursor(cursor) } : {}),
  }));
  return { items: result.Items ?? [], nextCursor: encodeCursor(result.LastEvaluatedKey) };
}

export async function scanPage(documentClient, params, { cursor, limit = 25 } = {}) {
  const safeLimit = validatePaginationLimit(limit);
  const result = await documentClient.send(new ScanCommand({
    ...params,
    Limit: safeLimit,
    ...(cursor ? { ExclusiveStartKey: decodeCursor(cursor) } : {}),
  }));
  return { items: result.Items ?? [], nextCursor: encodeCursor(result.LastEvaluatedKey) };
}
