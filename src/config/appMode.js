const env = import.meta.env || {};
export function resolveAppMode(value = "demo") {
  const mode = String(value || "demo").trim().toLowerCase();
  if (!["demo", "aws"].includes(mode)) throw new Error(`Invalid VITE_APP_DATA_MODE "${mode}". Expected "demo" or "aws".`);
  return mode;
}

export function normalizeCognitoHostedUiOrigin(value, region = "ap-southeast-1") {
  const input = String(value || "").trim();
  const awsRegion = String(region || "").trim();
  if (!input) return "";
  if (!awsRegion) throw new Error("A Cognito region is required to normalize the Hosted UI domain.");

  // Cognito domain prefixes contain no dots; expand them to the regional AWS domain.
  if (/^[a-z0-9-]+$/i.test(input)) {
    return `https://${input}.auth.${awsRegion}.amazoncognito.com`;
  }

  let parsed;
  try {
    parsed = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(input) ? input : `https://${input}`);
  } catch {
    throw new Error(`Invalid VITE_COGNITO_DOMAIN "${input}".`);
  }
  if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) {
    throw new Error("VITE_COGNITO_DOMAIN must be an HTTPS Cognito Hosted UI URL, hostname, or domain prefix.");
  }

  const regionalDomain = parsed.hostname.match(/^(.+)\.auth\.([a-z0-9-]+)\.amazoncognito\.com$/i);
  if (regionalDomain && regionalDomain[2] !== awsRegion) {
    throw new Error(`Cognito Hosted UI domain region "${regionalDomain[2]}" does not match configured region "${awsRegion}".`);
  }
  return parsed.origin;
}

export const APP_DATA_MODE = resolveAppMode(env.VITE_APP_DATA_MODE);
export const IS_AWS_MODE = APP_DATA_MODE === "aws";
export const appConfig = Object.freeze({
  dataMode: APP_DATA_MODE,
  apiBaseUrl: String(env.VITE_API_BASE_URL || "").trim().replace(/\/$/, ""),
  cognitoRegion: String(env.VITE_COGNITO_REGION || "ap-southeast-1").trim(),
  cognitoUserPoolId: String(env.VITE_COGNITO_USER_POOL_ID || "").trim(),
  cognitoClientId: String(env.VITE_COGNITO_CLIENT_ID || "").trim(),
  cognitoDomain: normalizeCognitoHostedUiOrigin(env.VITE_COGNITO_DOMAIN, String(env.VITE_COGNITO_REGION || "ap-southeast-1").trim()),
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
