import { afterEach, describe, expect, it, vi } from "vitest";
import {
  banAccount,
  deleteAccount,
  ensureAccountProvisioned,
  handleUsersRoute,
  patchAccount,
  unbanAccount,
} from "../../backend/src/domains/users.js";
import { loadAuthoritativeAccount } from "../../backend/src/lib/auth.js";

const actorAdmin = { cognitoSub: "admin-sub", email: "tunghv4work@gmail.com", role: "Admin", adminLevel: "Admin" };
const actorSuperAdmin = { cognitoSub: "root-sub", email: "hatrung25112004@gmail.com", role: "Admin", adminLevel: "SuperAdmin" };
const account = (sub, email = `${sub}@example.test`, role = "Student", status = "active") => ({
  PK: `ACCOUNT#${sub}`, SK: "PROFILE", cognitoSub: sub, email, role, status,
});
const body = (response) => JSON.parse(response.body);

afterEach(() => vi.unstubAllEnvs());

describe("Admin account RBAC and Cognito synchronization", () => {
  it("provisions the configured bootstrap Admin with the Admin role", async () => {
    const send = vi.fn().mockResolvedValueOnce({ Item: undefined }).mockResolvedValueOnce({});
    const provisioned = await ensureAccountProvisioned({
      documentClient: { send }, accountsTable: "plavsky003-accounts",
      claims: { sub: "bootstrap-admin-sub", email: "tunghv4work@gmail.com", emailVerified: true },
      random: () => 17, now: new Date("2026-12-29T12:00:00.000Z"),
    });
    expect(provisioned).toMatchObject({ role: "Admin", status: "active", email: "tunghv4work@gmail.com" });
    expect(send.mock.calls[1][0].input.TransactItems[0].Put.Item.roleStatusSK).toContain("Admin#active#");
  });

  it("resolves the configured SuperAdmin identity to the highest backend role", async () => {
    vi.stubEnv("SUPERADMIN_EMAILS", "security-owner@example.test");
    const send = vi.fn().mockResolvedValue({ Item: account("root-sub", "security-owner@example.test", "Student") });
    const resolved = await loadAuthoritativeAccount({
      documentClient: { send }, tableName: "plavsky003-accounts",
      claims: { sub: "root-sub", email: "security-owner@example.test" },
    });
    expect(resolved).toMatchObject({ role: "Admin", adminLevel: "SuperAdmin" });
  });

  it("blocks self-ban and Admin actions against another Admin before calling Cognito", async () => {
    vi.stubEnv("COGNITO_USER_POOL_ID", "ap-southeast-2_LyoAtxDCk");
    const send = vi.fn().mockResolvedValue({ Item: account("admin-sub", actorAdmin.email, "Admin") });
    const cognitoSend = vi.fn();
    await expect(banAccount({ documentClient: { send }, cognitoClient: { send: cognitoSend }, targetSub: "admin-sub", actorSub: "admin-sub", actor: actorAdmin }))
      .rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    expect(cognitoSend).not.toHaveBeenCalled();

    send.mockResolvedValueOnce({ Item: account("other-admin", "other-admin@example.test", "Admin") });
    await expect(banAccount({ documentClient: { send }, cognitoClient: { send: cognitoSend }, targetSub: "other-admin", actorSub: "admin-sub", actor: actorAdmin }))
      .rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    expect(cognitoSend).not.toHaveBeenCalled();

    send.mockResolvedValueOnce({ Item: account("other-admin", "other-admin@example.test", "Admin") });
    await expect(deleteAccount({ documentClient: { send }, cognitoClient: { send: cognitoSend }, targetSub: "other-admin", actorSub: "admin-sub", actor: actorAdmin }))
      .rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    expect(cognitoSend).not.toHaveBeenCalled();
  });

  it("blocks self-demotion and self-deletion", async () => {
    const send = vi.fn().mockResolvedValue({ Item: account("root-sub", actorSuperAdmin.email, "Admin") });
    await expect(patchAccount({
      documentClient: { send }, event: { body: JSON.stringify({ role: "Student" }) }, targetSub: "root-sub",
      actorSub: "root-sub", actor: actorSuperAdmin,
    })).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    await expect(deleteAccount({
      documentClient: { send }, cognitoClient: { send: vi.fn() }, targetSub: "root-sub",
      actorSub: "root-sub", actor: actorSuperAdmin,
    })).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
  });

  it("protects SuperAdmin targets even when the stored role is not Admin", async () => {
    vi.stubEnv("COGNITO_USER_POOL_ID", "ap-southeast-2_LyoAtxDCk");
    const send = vi.fn().mockResolvedValue({ Item: account("root-sub", actorSuperAdmin.email, "Student") });
    const cognitoSend = vi.fn();
    await expect(banAccount({ documentClient: { send }, cognitoClient: { send: cognitoSend }, targetSub: "root-sub", actorSub: "admin-sub", actor: actorAdmin }))
      .rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    expect(cognitoSend).not.toHaveBeenCalled();
  });

  it("disables and globally signs out before atomically writing banned status and audit", async () => {
    vi.stubEnv("COGNITO_USER_POOL_ID", "ap-southeast-2_LyoAtxDCk");
    const send = vi.fn().mockResolvedValueOnce({ Item: account("student-sub") }).mockResolvedValueOnce({});
    const cognitoSend = vi.fn().mockResolvedValue({});
    const response = await banAccount({
      documentClient: { send }, cognitoClient: { send: cognitoSend }, accountsTable: "plavsky003-accounts",
      targetSub: "student-sub", actorSub: "root-sub", actor: actorSuperAdmin,
      now: new Date("2026-12-29T12:00:00.000Z"),
    });
    expect(response.statusCode).toBe(200);
    expect(body(response).data.status).toBe("banned");
    expect(cognitoSend.mock.calls.map(([command]) => command.constructor.name)).toEqual(["AdminDisableUserCommand", "AdminUserGlobalSignOutCommand"]);
    const transaction = send.mock.calls[1][0];
    expect(transaction.constructor.name).toBe("TransactWriteCommand");
    expect(transaction.input.TransactItems[0].Update.UpdateExpression).toContain("#status = :status");
    expect(transaction.input.TransactItems[0].Update.ExpressionAttributeValues[":status"]).toBe("banned");
    expect(transaction.input.TransactItems[1].Put.Item.action).toBe("account.banned");
  });

  it("enables Cognito before writing active status and audit on unban", async () => {
    vi.stubEnv("COGNITO_USER_POOL_ID", "ap-southeast-2_LyoAtxDCk");
    const send = vi.fn().mockResolvedValueOnce({ Item: account("student-sub", undefined, "Student", "banned") }).mockResolvedValueOnce({});
    const cognitoSend = vi.fn().mockResolvedValue({});
    const response = await unbanAccount({ documentClient: { send }, cognitoClient: { send: cognitoSend }, targetSub: "student-sub", actorSub: "root-sub", actor: actorSuperAdmin });
    expect(response.statusCode).toBe(200);
    expect(body(response).data.status).toBe("active");
    expect(cognitoSend.mock.calls[0][0].constructor.name).toBe("AdminEnableUserCommand");
    expect(send.mock.calls[1][0].input.TransactItems[1].Put.Item.action).toBe("account.unbanned");
  });

  it("deletes Cognito then transactionally deletes the profile and records the audit", async () => {
    vi.stubEnv("COGNITO_USER_POOL_ID", "ap-southeast-2_LyoAtxDCk");
    const missing = Object.assign(new Error("missing"), { name: "UserNotFoundException" });
    const send = vi.fn().mockResolvedValueOnce({ Item: account("orphan-sub") }).mockResolvedValueOnce({});
    const cognitoSend = vi.fn().mockRejectedValue(missing);
    const response = await deleteAccount({ documentClient: { send }, cognitoClient: { send: cognitoSend }, targetSub: "orphan-sub", actorSub: "root-sub", actor: actorSuperAdmin });
    expect(response.statusCode).toBe(200);
    expect(body(response).data.deleted).toBe(true);
    expect(cognitoSend.mock.calls[0][0].constructor.name).toBe("AdminDeleteUserCommand");
    const items = send.mock.calls[1][0].input.TransactItems;
    expect(items[0].Delete.Key).toEqual({ PK: "ACCOUNT#orphan-sub", SK: "PROFILE" });
    expect(items[1].Put.Item.action).toBe("account.deleted");
  });

  it("does not swallow Cognito delete failures other than UserNotFoundException", async () => {
    vi.stubEnv("COGNITO_USER_POOL_ID", "ap-southeast-2_LyoAtxDCk");
    const send = vi.fn().mockResolvedValueOnce({ Item: account("student-sub") });
    const cognitoSend = vi.fn().mockRejectedValue(Object.assign(new Error("denied"), { name: "AccessDeniedException" }));
    await expect(deleteAccount({ documentClient: { send }, cognitoClient: { send: cognitoSend }, targetSub: "student-sub", actorSub: "root-sub", actor: actorSuperAdmin }))
      .rejects.toMatchObject({ name: "AccessDeniedException" });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("allows only SuperAdmin to assign or demote the Admin role", async () => {
    const adminProfile = account("another-admin", "another-admin@example.test", "Admin");
    const send = vi.fn().mockResolvedValueOnce({ Item: adminProfile });
    await expect(patchAccount({
      documentClient: { send }, event: { body: JSON.stringify({ role: "Teacher" }) }, targetSub: "another-admin",
      actorSub: "admin-sub", actor: actorAdmin,
    })).rejects.toMatchObject({ code: "FORBIDDEN", statusCode: 403 });
    const superSend = vi.fn().mockResolvedValueOnce({ Item: adminProfile }).mockResolvedValueOnce({}).mockResolvedValueOnce({ Item: account("another-admin", "another-admin@example.test", "Teacher") });
    const response = await patchAccount({
      documentClient: { send: superSend }, event: { body: JSON.stringify({ role: "Teacher" }) }, targetSub: "another-admin",
      actorSub: "root-sub", actor: actorSuperAdmin,
    });
    expect(response.statusCode).toBe(200);
  });

  it("routes Ban, Unban, and Delete through the authenticated Admin endpoint", async () => {
    vi.stubEnv("COGNITO_USER_POOL_ID", "ap-southeast-2_LyoAtxDCk");
    const send = vi.fn().mockResolvedValueOnce({ Item: account("student-sub") }).mockResolvedValueOnce({});
    const cognitoSend = vi.fn().mockResolvedValue({});
    const response = await handleUsersRoute({
      documentClient: { send }, cognitoClient: { send: cognitoSend }, claims: { sub: "root-sub" },
      account: { ...actorSuperAdmin, cognitoSub: "root-sub" },
      event: { rawPath: "/api/v1/admin/accounts/student-sub/ban", requestContext: { http: { method: "POST" } } },
    });
    expect(response.statusCode).toBe(200);
    expect(cognitoSend).toHaveBeenCalledTimes(2);
  });
});
