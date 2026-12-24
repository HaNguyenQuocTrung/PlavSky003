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
    expect(sam).toContain("AllowedPattern: '^https://[^/]+$'");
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

  it("requires an HTTPS production origin and keeps AWS mode fail-closed", () => {
    expect(sam).not.toMatch(/FrontendBaseUrl:[\s\S]{0,100}Default:.*localhost/);
    expect(sam).not.toMatch(/AllowedOrigin:[\s\S]{0,100}Default:/);
    expect(sam).toContain("AllowOrigins: [!Ref FrontendBaseUrl]");
    expect(appMode).toContain('resolveAppMode(env.VITE_APP_DATA_MODE)');
    expect(appMode).toContain('if (config.dataMode !== "aws") return [];');
    expect(appMode).toContain("AWS mode configuration is incomplete");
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
    expect(sam).toMatch(/MejinApiKey:[\s\S]*?NoEcho: true/);
    expect(sam).not.toMatch(/PlavSkyApiLogGroup:[\s\S]*?DependsOn:/);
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
