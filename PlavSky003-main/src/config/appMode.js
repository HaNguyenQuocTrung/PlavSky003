const env = import.meta.env || {};
export function resolveAppMode(value = "demo") {
  const mode = String(value || "demo").trim().toLowerCase();
  if (!["demo", "aws"].includes(mode)) throw new Error(`Invalid VITE_APP_DATA_MODE "${mode}". Expected "demo" or "aws".`);
  return mode;
}

export const APP_DATA_MODE = resolveAppMode(env.VITE_APP_DATA_MODE);
export const IS_AWS_MODE = APP_DATA_MODE === "aws";
export const appConfig = Object.freeze({
  dataMode: APP_DATA_MODE,
  apiBaseUrl: String(env.VITE_API_BASE_URL || "").trim().replace(/\/$/, ""),
  cognitoRegion: String(env.VITE_COGNITO_REGION || "ap-southeast-1").trim(),
  cognitoUserPoolId: String(env.VITE_COGNITO_USER_POOL_ID || "").trim(),
  cognitoClientId: String(env.VITE_COGNITO_CLIENT_ID || "").trim(),
  cognitoDomain: String(env.VITE_COGNITO_DOMAIN || "").trim().replace(/^https?:\/\//, "").replace(/\/$/, ""),
});

export function validateAwsConfiguration(config = appConfig) {
  if (config.dataMode !== "aws") return [];
  return ["apiBaseUrl", "cognitoRegion", "cognitoUserPoolId", "cognitoClientId", "cognitoDomain"]
    .filter((key) => !config[key]);
}

export function assertAwsConfiguration(config = appConfig) {
  const missing = validateAwsConfiguration(config);
  if (missing.length) throw new Error(`AWS mode configuration is incomplete: ${missing.join(", ")}. Configure the VITE_* values; AWS mode never falls back to Supabase.`);
}
