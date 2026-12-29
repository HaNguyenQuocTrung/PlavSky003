const JSON_HEADERS = Object.freeze({
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
});

export function successResponse(data, { statusCode = 200, meta = {}, headers = {} } = {}) {
  return {
    statusCode,
    headers: { ...JSON_HEADERS, ...headers },
    body: JSON.stringify({ data, meta }),
  };
}

export function errorResponse(code, message, { statusCode = 400, details, headers = {} } = {}) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  return {
    statusCode,
    headers: { ...JSON_HEADERS, ...headers },
    body: JSON.stringify({ error }),
  };
}

export const badRequest = (message = "The request is invalid.", details) =>
  errorResponse("BAD_REQUEST", message, { statusCode: 400, details });
export const unauthorized = (message = "Authentication is required.") =>
  errorResponse("UNAUTHORIZED", message, { statusCode: 401 });
export const forbidden = (message = "You are not allowed to perform this action.") =>
  errorResponse("FORBIDDEN", message, { statusCode: 403 });
export const notFound = (message = "The requested resource was not found.") =>
  errorResponse("NOT_FOUND", message, { statusCode: 404 });
export const conflict = (message = "The request conflicts with the current resource state.") =>
  errorResponse("CONFLICT", message, { statusCode: 409 });
export const internalError = (message = "An unexpected error occurred.") =>
  errorResponse("INTERNAL_ERROR", message, { statusCode: 500 });
