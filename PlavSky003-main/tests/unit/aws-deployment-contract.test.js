import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

describe("AWS deployment contract", () => {
  const sam = read("backend/template.yaml");
  const cognito = read("src/services/cognitoAuth.js");
  const authContext = read("src/context/AuthContext.jsx");
  const appMode = read("src/config/appMode.js");

  it("keeps Cognito callback and authorization-code token exchange on the same frontend route", () => {
    expect(cognito).toContain('const redirect = `${window.location.origin}/login`;');
    expect(cognito).toContain('redirect_uri: redirect');
    expect(cognito).toContain('params.get("state") !== saved.state');
    expect(cognito).toContain('code_challenge_method: "S256"');
    expect(cognito).toContain('code_verifier: saved.verifier');
    expect(sam).toContain("AllowedPattern: '^$|^https://[^/]+$'");
    expect(sam).toContain("!Sub 'https://${PlavSkyFrontendDistribution.DomainName}/login'");
    expect(sam).not.toContain("/auth/callback");
    expect(authContext).toContain("completeHostedUiCallback()");
  });

  it("exempts health, public feedback, and CORS preflight while protecting API data routes", () => {
    expect(sam).toMatch(/PublicFeedback:[\s\S]*?Path: \/api\/v1\/feedback[\s\S]*?Method: POST[\s\S]*?Authorizer: NONE/);
    expect(sam).toMatch(/Health:[\s\S]*?Path: \/api\/v1\/health[\s\S]*?Method: GET[\s\S]*?Authorizer: NONE/);
    expect(sam).toMatch(/OptionsProxy:[\s\S]*?Path: \/api\/v1\/\{proxy\+\}[\s\S]*?Method: OPTIONS[\s\S]*?Authorizer: NONE/);
    expect(sam).toMatch(/DefaultAuthorizer: CognitoJwtAuthorizer[\s\S]*?ApiProxy:[\s\S]*?Path: \/api\/v1\/\{proxy\+\}[\s\S]*?Method: ANY/);
    expect(read("backend/src/handler.js")).toContain('method === "OPTIONS"');
    expect(read("backend/src/handler.js")).toContain('method === "POST" && path === "/api/v1/feedback"');
    expect(read("backend/src/domains/feedback.js")).toMatch(/Admin|admin/);
  });

  it("supports a two-pass CloudFront origin bootstrap and keeps API CORS exact-origin", () => {
    expect(sam).toMatch(/FrontendBaseUrl:[\s\S]*?Default: ''[\s\S]*?AllowedPattern: '\^\$\|\^https:\/\/\[\^\/\]\+\$'/);
    expect(sam).toMatch(/AllowedOrigin:[\s\S]*?Default: ''[\s\S]*?AllowedPattern: '\^\$\|\^https:\/\/\[\^\/\]\+\$'/);
    expect(sam).toContain("AllowOrigins: [!Ref AllowedOrigin]");
    expect(sam).toContain("AllowOrigins: [!Ref FrontendBaseUrl]");
    expect(sam).toContain("HasFrontendBaseUrl: !Not [!Equals [!Ref FrontendBaseUrl, '']]");
    expect(sam).toMatch(/CallbackURLs:[\s\S]*?HasCustomFrontendDomain[\s\S]*?PlavSkyFrontendDistribution\.DomainName/);
    expect(sam).toMatch(/LogoutURLs:[\s\S]*?HasCustomFrontendDomain[\s\S]*?PlavSkyFrontendDistribution\.DomainName/);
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
    expect(sam).toContain("Default: plavsky003-2026-unique");
    expect(sam).toMatch(/CallbackURLs:[\s\S]*?PlavSkyFrontendDistribution\.DomainName/);
    expect(sam).toMatch(/LogoutURLs:[\s\S]*?PlavSkyFrontendDistribution\.DomainName/);
    expect(sam).not.toMatch(/PlavSkyApiLogGroup:[\s\S]*?DependsOn:/);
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
