import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

describe("AWS deployment contract", () => {
  const sam = read("backend/template.yaml");
  const cognito = read("src/services/cognitoAuth.js");
  const authContext = read("src/context/AuthContext.jsx");
  const appMode = read("src/config/appMode.js");
  const aiContext = read("src/context/PlavSkyAIContext.jsx");

  it("requires complete AWS frontend configuration and an API Gateway root URL", () => {
    const build = read("scripts/build-aws.mjs");
    const pkg = JSON.parse(read("package.json"));
    const apiClient = read("src/services/apiClient.js");
    expect(build).toContain('"VITE_API_BASE_URL"');
    expect(build).toContain('"VITE_COGNITO_USER_POOL_ID"');
    expect(build).toContain('"VITE_COGNITO_CLIENT_ID"');
    expect(build).toContain('"VITE_COGNITO_DOMAIN"');
    expect(build).toContain("/\\/api\\/v1\\/?$/i");
    expect(build).toContain('process.env.ALLOW_MISSING_AWS_ENV !== "1"');
    expect(pkg.scripts["test:aws-bundle"]).toContain("ALLOW_MISSING_AWS_ENV=1");
    expect(apiClient).toContain('`${baseUrl}${path.startsWith("/") ? path : `/${path}`}`');
    expect(read("backend/README.md")).toContain("API Gateway **root URL only**");
  });

  it("keeps Lambda timeout longer than the bounded Gemini provider timeout", () => {
    expect(sam).toMatch(/Globals:[\s\S]*?Function:[\s\S]*?Timeout: 30/);
    expect(read("backend/src/domains/mejin.js")).toContain("setTimeout(() => controller.abort(), 15000)");
  });

  it("keeps Cognito callback and authorization-code token exchange on the same frontend route", () => {
    expect(cognito).toContain('const frontendBaseUrl = () => String(import.meta.env.VITE_FRONTEND_BASE_URL || window.location.origin)');
    expect(cognito).toContain('const redirect = `${frontendBaseUrl()}/login`;');
    expect(cognito).toContain('redirect_uri: redirect');
    expect(cognito).toContain('params.get("state") !== saved.state');
    expect(cognito).toContain('code_challenge_method: "S256"');
    expect(cognito).toContain('code_verifier: saved.verifier');
    expect(sam).toContain("AllowedPattern: '^$|^https://[^/]+$'");
    expect(sam).toContain("!Sub '${FrontendBaseUrl}/login'");
    expect(sam).not.toContain("/auth/callback");
    expect(authContext).toContain("completeHostedUiCallback()");
  });

  it("exempts only health and public feedback submission at the API Gateway route level", () => {
    expect(sam).toMatch(/PublicFeedback:[\s\S]*?Path: \/api\/v1\/feedback[\s\S]*?Method: POST[\s\S]*?Authorizer: NONE/);
    expect(sam).toMatch(/Health:[\s\S]*?Path: \/api\/v1\/health[\s\S]*?Method: GET[\s\S]*?Authorizer: NONE/);
    expect(sam).toMatch(/DefaultAuthorizer: CognitoJwtAuthorizer[\s\S]*?ApiProxy:[\s\S]*?Path: \/api\/v1\/\{proxy\+\}[\s\S]*?Method: ANY/);
    expect(read("backend/src/handler.js")).toContain('method === "POST" && path === "/api/v1/feedback"');
    expect(read("backend/src/domains/feedback.js")).toMatch(/Admin|admin/);
  });

  it("supports a two-pass CloudFront origin bootstrap and keeps API CORS exact-origin", () => {
    expect(sam).toMatch(/FrontendBaseUrl:[\s\S]*?Default: ''[\s\S]*?AllowedPattern: '\^\$\|\^https:\/\/\[\^\/\]\+\$'/);
    expect(sam).toMatch(/AllowedOrigin:[\s\S]*?Default: ''[\s\S]*?AllowedPattern: '\^\$\|\^https:\/\/\[\^\/\]\+\$'/);
    expect(sam).toContain("AllowOrigins: [!Ref AllowedOrigin]");
    expect(sam).toContain("AllowOrigins: [!Ref FrontendBaseUrl]");
    expect(sam).toContain("HasFrontendBaseUrl: !Not [!Equals [!Ref FrontendBaseUrl, '']]");
    expect(sam).toContain("CallbackURLs: !If [HasFrontendBaseUrl, [!Sub '${FrontendBaseUrl}/login'], !Ref AWS::NoValue]");
    expect(appMode).toContain('resolveAppMode(env.VITE_APP_DATA_MODE)');
    expect(appMode).toContain('if (config.dataMode !== "aws") return [];');
    expect(appMode).toContain("AWS mode configuration is incomplete");
  });

  it("provisions a private retained S3 origin protected by CloudFront OAC", () => {
    expect(sam).toMatch(/PlavSkyFrontendBucket:[\s\S]*?Type: AWS::S3::Bucket[\s\S]*?DeletionPolicy: Retain[\s\S]*?UpdateReplacePolicy: Retain/);
    expect(sam).toContain("BlockPublicAcls: true");
    expect(sam).toContain("BlockPublicPolicy: true");
    expect(sam).toContain("IgnorePublicAcls: true");
    expect(sam).toContain("RestrictPublicBuckets: true");
    expect(sam).toContain("SSEAlgorithm: AES256");
    expect(sam).toContain("Status: Enabled");
    expect(sam).toMatch(/PlavSkyFrontendOriginAccessControl:[\s\S]*?Type: AWS::CloudFront::OriginAccessControl[\s\S]*?OriginAccessControlOriginType: s3[\s\S]*?SigningBehavior: always[\s\S]*?SigningProtocol: sigv4/);
    expect(sam).toContain("OriginAccessControlId: !Ref PlavSkyFrontendOriginAccessControl");
    expect(sam).toMatch(/PlavSkyFrontendBucketPolicy:[\s\S]*?Principal:[\s\S]*?Service: cloudfront.amazonaws.com[\s\S]*?Action: s3:GetObject[\s\S]*?AWS:SourceArn: !Sub 'arn:\$\{AWS::Partition\}:cloudfront::\$\{AWS::AccountId\}:distribution\/\$\{PlavSkyFrontendDistribution\}'/);
  });

  it("configures CloudFront SPA fallback, cache policies, optional TLS domain and hosting outputs", () => {
    expect(sam).toMatch(/PlavSkyFrontendDistribution:[\s\S]*?Type: AWS::CloudFront::Distribution/);
    expect(sam).toContain("DefaultRootObject: index.html");
    expect(sam).toContain("ViewerProtocolPolicy: redirect-to-https");
    expect(sam).toContain("PathPattern: /assets/*");
    expect(sam).toContain("CachePolicyId: 658327ea-f89d-4fab-a63d-7e88639e58f6");
    expect(sam).toContain("CachePolicyId: 4135ea2d-6df8-44a3-9df3-4b5a84be39ad");
    expect(sam).toMatch(/ErrorCode: 403[\s\S]*?ResponseCode: 200[\s\S]*?ResponsePagePath: \/index\.html/);
    expect(sam).toMatch(/ErrorCode: 404[\s\S]*?ResponseCode: 200[\s\S]*?ResponsePagePath: \/index\.html/);
    expect(sam).toContain("Aliases: !If [HasCustomFrontendDomain, [!Ref FrontendDomainName], !Ref AWS::NoValue]");
    expect(sam).toContain("CloudFrontDefaultCertificate: true");
    expect(sam).toContain("FrontendBucketName:");
    expect(sam).toContain("FrontendDistributionId:");
    expect(sam).toContain("FrontendDistributionDomain:");
    expect(sam).toContain("FrontendCustomDomainRequiresCertificate:");
  });

  it("keeps the default build in demo mode and provides an isolated AWS build", () => {
    const pkg = JSON.parse(read("package.json"));
    const vite = read("vite.config.js");
    const awsBuild = read("scripts/build-aws.mjs");
    expect(pkg.scripts.build).toBe("vite build");
    expect(pkg.scripts["build:aws"]).toBe("node scripts/build-aws.mjs");
    expect(pkg.scripts.test).toContain("npm run test:aws-bundle");
    expect(vite).toContain('|| "demo"');
    expect(awsBuild).toContain("VITE_APP_DATA_MODE: \"aws\"");
    expect(awsBuild).toContain('"dist-aws"');
  });

  it("hardens SAM runtime and optional Google federation without redundant log-group dependency", () => {
    expect(sam).toContain("Runtime: nodejs22.x");
    expect(sam).toContain("HasGoogleCredentials: !And");
    expect(sam).toMatch(/PlavSkyGoogleIdentityProvider:[\s\S]*?Condition: HasGoogleCredentials/);
    expect(sam).toMatch(/PlavSkyGoogleUserPoolClient:[\s\S]*?Condition: HasGoogleCredentials[\s\S]*?DependsOn: PlavSkyGoogleIdentityProvider[\s\S]*?SupportedIdentityProviders: \[COGNITO, Google\]/);
    expect(sam).toContain("SupportedIdentityProviders: [COGNITO]");
    expect(sam).toContain("COGNITO_CLIENT_ID: !If [HasGoogleCredentials, !Ref PlavSkyGoogleUserPoolClient, !Ref PlavSkyUserPoolClient]");
    expect(sam).toContain("audience: !If [HasGoogleCredentials, [!Ref PlavSkyUserPoolClient, !Ref PlavSkyGoogleUserPoolClient], [!Ref PlavSkyUserPoolClient]]");
    expect(sam).toMatch(/GoogleClientSecret:[\s\S]*?Default: ''[\s\S]*?NoEcho: true/);
    expect(sam).toMatch(/GeminiApiKey:[\s\S]*?NoEcho: true/);
    expect(sam).toContain("GEMINI_API_KEY: !Ref GeminiApiKey");
    expect(sam).toContain("GEMINI_MODEL: !Ref GeminiModel");
    expect(sam).toContain("Default: gemini-2.5-flash");
    expect(sam).toMatch(/PlavSkyApiFunction:[\s\S]*?GEMINI_API_KEY: !Ref GeminiApiKey[\s\S]*?GEMINI_MODEL: !Ref GeminiModel/);
    expect(sam).not.toMatch(/NotificationOutboxWorkerFunction:[\s\S]*?GEMINI_API_KEY/);
    expect(sam).not.toMatch(/MEJIN_API_(?:KEY|SECRET)/);
    expect(sam).not.toMatch(/PlavSkyApiLogGroup:[\s\S]*?DependsOn:/);
  });

  it("keeps both authenticated AI API aliases throttled and migrates AWS clients to the canonical path", () => {
    expect(sam).toMatch(/'POST \/api\/v1\/mejin\/chat':[\s\S]*?ThrottlingBurstLimit: 5[\s\S]*?ThrottlingRateLimit: 2[\s\S]*?'POST \/api\/v1\/ai\/chat':[\s\S]*?ThrottlingBurstLimit: 5[\s\S]*?ThrottlingRateLimit: 2/);
    expect(aiContext).toContain('apiClient.post("/api/v1/ai/chat"');
    expect(aiContext).not.toContain('apiClient.post("/api/v1/mejin/chat"');
    expect(aiContext).toContain("if (!IS_AWS_MODE)");
    expect(aiContext).toContain('setStatus(IS_AWS_MODE ? "error" : "offline")');
  });

  it("keeps Admin AI configuration behind the authenticated API and never places provider credentials in the UI", () => {
    const handler = read("backend/src/handler.js");
    const configDomain = read("backend/src/domains/aiConfig.js");
    const adminUi = read("src/pages/AdminAISettings.jsx");
    expect(sam).toContain("DefaultAuthorizer: CognitoJwtAuthorizer");
    expect(handler).toContain("handleAIConfigRoute");
    expect(configDomain).toContain('requireRole(account, ["Admin"])');
    expect(configDomain).toContain("AI_MODEL_ALLOWLIST.includes(value.model)");
    expect(adminUi).toContain('/api/v1/admin/ai-config');
    expect(adminUi).not.toContain("GEMINI_API_KEY:");
    expect(adminUi).not.toContain("GEMINI_API_KEY");
    expect(adminUi).not.toContain("apiKey");
    expect(adminUi).toContain('"Preview only. No backend settings were changed."');
    expect(sam).toMatch(/Sid: RecordsDataAccess[\s\S]*?dynamodb:GetItem[\s\S]*?dynamodb:PutItem[\s\S]*?!GetAtt PlavSkyRecords.Arn/);
  });

  it("defines safe-default AI governance metrics and disabled-by-default alarms", () => {
    const governance = read("backend/src/domains/aiGovernance.js");
    expect(sam).toMatch(/EnableAIGovernanceAlarms:[\s\S]*?Default: 'false'[\s\S]*?AllowedValues: \['true', 'false'\]/);
    expect(sam).toMatch(/AIBudgetRejectedMetricFilter:[\s\S]*?MetricNamespace: PlavSky\/AI[\s\S]*?MetricName: BudgetRejected/);
    expect(sam).toMatch(/AIRateLimitRejectedMetricFilter:[\s\S]*?MetricNamespace: PlavSky\/AI[\s\S]*?MetricName: RateLimitRejected/);
    expect(sam).toMatch(/AIBudgetRejectedAlarm:[\s\S]*?ActionsEnabled: !If \[AIGovernanceAlarmsEnabled, true, false\]/);
    expect(sam).toMatch(/AIRateLimitRejectedAlarm:[\s\S]*?ActionsEnabled: !If \[AIGovernanceAlarmsEnabled, true, false\]/);
    expect(governance).toContain("TransactWriteCommand");
    expect(governance).toContain("AI_USAGE#GLOBAL");
    expect(governance).toContain("AI_AUDIT#");
  });

  it("keeps CloudWatch AI metric filters tied to sanitized markers and documents retention/notification gaps", () => {
    const governance = read("backend/src/domains/aiGovernance.js");
    const aiDomain = read("backend/src/domains/mejin.js");
    const runbook = read("backend/README.md");
    expect(sam).toMatch(/PlavSkyApiLogGroup:[\s\S]*?RetentionInDays: 30/);
    expect(sam).toMatch(/AIBudgetRejectedMetricFilter:[\s\S]*?FilterPattern: '"PLAVSKY_AI_BUDGET_REJECTED"'/);
    expect(sam).toMatch(/AIRateLimitRejectedMetricFilter:[\s\S]*?FilterPattern: '"PLAVSKY_AI_RATE_LIMIT_REJECTED"'/);
    expect(aiDomain).toContain('console.info("PLAVSKY_AI_BUDGET_REJECTED")');
    expect(aiDomain).toContain('console.info("PLAVSKY_AI_RATE_LIMIT_REJECTED")');
    expect(governance).toContain("400 * 24 * 60 * 60");
    expect(governance).toContain('"CONFIG_UPDATED", "BUDGET_REJECTED", "RATE_LIMIT_REJECTED"');
    expect(runbook).toContain("400 days");
    expect(runbook).toContain("30 days");
    expect(runbook).toContain("no SNS/AlarmActions target is declared");
    expect(sam).not.toMatch(/AIBudgetRejectedAlarm:[\s\S]*?AlarmActions:/);
    expect(sam).not.toMatch(/AIRateLimitRejectedAlarm:[\s\S]*?AlarmActions:/);
  });

  it("declares sparse Admin global-read GSIs and DynamoDB TTL for quota/outbox records", () => {
    expect(sam).toMatch(/IndexName: AdminClassroomsIndex[\s\S]*?AttributeName: adminClassroomPK[\s\S]*?AttributeName: adminClassroomSK/);
    expect(sam).toMatch(/IndexName: AdminAssignmentsIndex[\s\S]*?AttributeName: adminAssignmentPK[\s\S]*?AttributeName: adminAssignmentSK/);
    expect(sam).toMatch(/IndexName: AdminParentConnectionsIndex[\s\S]*?AttributeName: adminParentConnectionPK[\s\S]*?AttributeName: adminParentConnectionSK/);
    expect(sam).toMatch(/PlavSkyRecords:[\s\S]*?TimeToLiveSpecification:[\s\S]*?AttributeName: expiresAt[\s\S]*?Enabled: true/);
  });

  it("wires the notification outbox worker through a disabled-by-default schedule, SQS retry/DLQ, alarm, and scoped DynamoDB access", () => {
    expect(sam).toMatch(/EnableNotificationOutboxSchedule:[\s\S]*?Default: 'false'[\s\S]*?AllowedValues: \['true', 'false'\]/);
    expect(sam).toMatch(/NotificationOutboxSchedule:[\s\S]*?Type: AWS::Events::Rule[\s\S]*?ScheduleExpression: rate\(1 minute\)[\s\S]*?State: !If \[NotificationOutboxScheduleEnabled, ENABLED, DISABLED\]/);
    expect(sam).toMatch(/NotificationOutboxQueue:[\s\S]*?Type: AWS::SQS::Queue[\s\S]*?VisibilityTimeout: 180[\s\S]*?RedrivePolicy:[\s\S]*?deadLetterTargetArn: !GetAtt NotificationOutboxDeadLetterQueue.Arn[\s\S]*?maxReceiveCount: 5/);
    expect(sam).toMatch(/NotificationOutboxDeadLetterQueue:[\s\S]*?MessageRetentionPeriod: 1209600/);
    expect(sam).toMatch(/NotificationOutboxWorkerFunction:[\s\S]*?Handler: src\/notificationOutboxWorker.handler[\s\S]*?dynamodb:Query[\s\S]*?dynamodb:PutItem[\s\S]*?dynamodb:UpdateItem[\s\S]*?\$\{PlavSkyRecords.Arn\}\/index\/ClassroomRecordsIndex[\s\S]*?Type: SQS/);
    expect(sam).toMatch(/NotificationOutboxDeadLetterAlarm:[\s\S]*?Type: AWS::CloudWatch::Alarm[\s\S]*?ApproximateNumberOfMessagesVisible[\s\S]*?Threshold: 0/);
    expect(read("backend/src/notificationOutboxWorker.js")).toContain("processPendingNotificationOutbox");
  });

  it("provides a read-only-by-default Admin GSI backfill with explicit apply mode", () => {
    const script = read("scripts/backfill-admin-gsis.mjs");
    expect(script).toContain("dryRun: true");
    expect(script).toContain('arg === "--apply"');
    expect(script).toContain('arg === "--dry-run"');
    expect(script).toContain('index: "AdminClassroomsIndex"');
    expect(script).toContain('index: "AdminAssignmentsIndex"');
    expect(script).toContain('index: "AdminParentConnectionsIndex"');
    expect(script).toContain("ConditionExpression: absent");
  });

  it("scans the actual AWS output for demo assessment and grading markers", () => {
    const verifier = read("scripts/verify-aws-answer-key-bundle.mjs");
    expect(verifier).toContain('join(root, "dist-aws")');
    expect(verifier).toContain('"demoAnswerKeys"');
    expect(verifier).toContain('"demoCodeEvaluator"');
    expect(verifier).toContain('"checkDemoAnswer"');
    expect(verifier).toContain('"gradeDemoQuizAttempt"');
    expect(verifier).toContain('"loadDemoCodeEvaluator"');
  });
});
