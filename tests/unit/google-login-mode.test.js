import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

describe("Google login mode isolation", () => {
  const login = read("src/pages/PublicPages.jsx");
  const auth = read("src/context/AuthContext.jsx");

  it("always starts Cognito Hosted UI in AWS mode, independently of demo configuration", () => {
    expect(login).toContain('await signInWithGoogle()');
    expect(auth).toContain('signInWithGoogle: async () => { try { await startHostedUi("Google");');
    expect(auth).toContain("configured: true, session, profile, authLoading, authError,");
  });

  it("does not expose sample Google accounts", () => {
    expect(login).not.toContain("googlePickerOpen");
    expect(login).not.toContain("demo.student@gmail.com");
  });
});
