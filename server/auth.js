import crypto from "node:crypto";
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import { isValidRegistrationPassword } from "./passwordPolicy.js";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const roles = new Set(["ADMIN", "TEACHER", "STUDENT", "PARENT"]);
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

function cleanString(value, max = 200) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function createStudentCode(db) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = `PPSE${String(new Date().getFullYear()).slice(-2)}${String(crypto.randomInt(0, 10000)).padStart(4, "0")}`;
    if (!db.prepare("SELECT 1 FROM users WHERE student_code=?").get(code)) return code;
  }
  throw new Error("Could not allocate a unique Student ID");
}

function userView(user) {
  return {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    avatar_url: user.avatar_url,
    student_code: user.student_code || null,
    provider: user.provider,
    role: user.role,
    is_active: Boolean(user.is_active),
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

function issueTokens(db, user) {
  const accessToken = jwt.sign(
    { sub: user.id, role: user.role, type: "access" },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_TTL || "15m", issuer: "plavsky" },
  );
  const refreshToken = crypto.randomBytes(48).toString("base64url");
  const refreshHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
  const expires = new Date(Date.now() + Number(process.env.JWT_REFRESH_DAYS || 30) * 86400000).toISOString();
  db.prepare("INSERT INTO refresh_sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(crypto.randomUUID(), user.id, refreshHash, expires, new Date().toISOString());
  return { accessToken, refreshToken, tokenType: "Bearer", expiresIn: process.env.JWT_ACCESS_TTL || "15m" };
}

function verifyAccess(db, req, res, next) {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: "Authentication required" });
  try {
    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET, { issuer: "plavsky" });
    if (payload.type !== "access") throw new Error("Wrong token type");
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(payload.sub);
    if (!user || !user.is_active) return res.status(401).json({ error: "Account is inactive or unavailable" });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired access token" });
  }
}

function requireRoles(...allowed) {
  return (req, res, next) => {
    if (!req.user || !allowed.includes(req.user.role)) return res.status(403).json({ error: "Insufficient role" });
    next();
  };
}

async function verifyCaptcha(token, remoteip) {
  if (!process.env.TURNSTILE_SECRET_KEY) throw new Error("CAPTCHA is not configured");
  if (typeof token !== "string" || token.length < 10 || token.length > 2048) return false;
  const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: token });
  if (remoteip) body.set("remoteip", remoteip);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return false;
  const result = await response.json();
  return result.success === true && (!process.env.TURNSTILE_HOSTNAME || result.hostname === process.env.TURNSTILE_HOSTNAME);
}

async function verifyGoogle(credential) {
  if (!process.env.GOOGLE_CLIENT_ID) throw new Error("Google sign-in is not configured");
  const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
  const payload = ticket.getPayload();
  if (!payload?.sub || !payload.email || payload.email_verified !== true) throw new Error("Google account is not verified");
  return { id: payload.sub, email: payload.email.toLowerCase(), name: payload.name || payload.email, avatar: payload.picture || null };
}

export function createAuthRouter(db) {
  const router = express.Router();

  router.get("/config", (_req, res) => {
    res.set("Cache-Control", "private, max-age=60");
    return res.json({
      googleClientId: process.env.GOOGLE_CLIENT_ID || null,
      turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || null,
    });
  });

  router.post("/register", async (req, res) => {
    const email = cleanString(req.body.email, 254).toLowerCase();
    const fullName = cleanString(req.body.full_name, 120);
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const role = cleanString(req.body.role || "STUDENT", 20).toUpperCase();
    if (!emailPattern.test(email) || !fullName || !isValidRegistrationPassword(password) || role !== "STUDENT")
      return res.status(400).json({ error: "Valid email, full name, strong password, and STUDENT role are required" });
    try {
      if (!(await verifyCaptcha(req.body.captchaToken, req.ip))) return res.status(400).json({ error: "CAPTCHA verification failed" });
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const passwordHash = await bcrypt.hash(password, 12);
      db.prepare("INSERT INTO users (id,email,password_hash,full_name,avatar_url,provider,provider_id,role,is_active,created_at,updated_at,student_code) VALUES (?,?,?,?,NULL,'local',NULL,'STUDENT',1,?,?,?)")
        .run(id, email, passwordHash, fullName, now, now, createStudentCode(db));
      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
      return res.status(201).json({ user: userView(user), ...issueTokens(db, user) });
    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT_UNIQUE") return res.status(409).json({ error: "An account already uses this email" });
      if (error.message === "CAPTCHA is not configured") return res.status(503).json({ error: "CAPTCHA verification is unavailable" });
      return res.status(400).json({ error: "Registration could not be completed" });
    }
  });

  router.post("/login", async (req, res) => {
    const email = cleanString(req.body.email, 254).toLowerCase();
    const password = typeof req.body.password === "string" ? req.body.password : "";
    if (!emailPattern.test(email) || password.length < 1 || password.length > 200) return res.status(400).json({ error: "Invalid email or password" });
    try {
      if (!(await verifyCaptcha(req.body.captchaToken, req.ip))) return res.status(400).json({ error: "CAPTCHA verification failed" });
      const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
      if (!user || !user.password_hash || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: "Invalid email or password" });
      if (!user.is_active) return res.status(403).json({ error: "Account is inactive" });
      return res.json({ user: userView(user), ...issueTokens(db, user) });
    } catch (error) {
      if (error.message === "CAPTCHA is not configured") return res.status(503).json({ error: "CAPTCHA verification is unavailable" });
      return res.status(400).json({ error: "CAPTCHA verification failed" });
    }
  });

  router.post("/google", async (req, res) => {
    try {
      const identity = await verifyGoogle(cleanString(req.body.credential, 8192));
      const user = findOrCreateSocialUser(db, "google", identity);
      if (!user.is_active) return res.status(403).json({ error: "Account is inactive" });
      return res.json({ user: userView(user), ...issueTokens(db, user) });
    } catch (error) { return res.status(401).json({ error: error.message || "Google credential is invalid" }); }
  });

  router.post("/refresh-token", (req, res) => {
    const token = cleanString(req.body.refreshToken, 256);
    if (!token) return res.status(400).json({ error: "refreshToken is required" });
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    const session = db.prepare("SELECT * FROM refresh_sessions WHERE token_hash = ?").get(hash);
    if (!session || session.revoked_at || Date.parse(session.expires_at) <= Date.now()) return res.status(401).json({ error: "Invalid or expired refresh token" });
    const user = db.prepare("SELECT * FROM users WHERE id = ? AND is_active = 1").get(session.user_id);
    if (!user) return res.status(401).json({ error: "Account is inactive or unavailable" });
    db.prepare("UPDATE refresh_sessions SET revoked_at = ? WHERE id = ?").run(new Date().toISOString(), session.id);
    return res.json({ user: userView(user), ...issueTokens(db, user) });
  });

  router.post("/logout", (req, res) => {
    const token = cleanString(req.body.refreshToken, 256);
    if (token) {
      const hash = crypto.createHash("sha256").update(token).digest("hex");
      db.prepare("UPDATE refresh_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL").run(new Date().toISOString(), hash);
    }
    return res.status(204).end();
  });

  router.get("/me", (req, res, next) => verifyAccess(db, req, res, next), (req, res) => res.json({ user: userView(req.user) }));
  router.get("/admin-check", (req, res, next) => verifyAccess(db, req, res, next), requireRoles("ADMIN"), (_req, res) => res.json({ ok: true }));
  return router;
}

function findOrCreateSocialUser(db, provider, identity) {
  const byProvider = db.prepare("SELECT * FROM users WHERE provider = ? AND provider_id = ?").get(provider, identity.id);
  if (byProvider) return byProvider;
  const existing = db.prepare("SELECT * FROM users WHERE email = ?").get(identity.email);
  if (existing) {
    if (existing.provider !== "local" || existing.provider_id) throw new Error("Email is linked to another sign-in provider");
    db.prepare("UPDATE users SET provider = ?, provider_id = ?, avatar_url = COALESCE(avatar_url, ?), updated_at = ? WHERE id = ?")
      .run(provider, identity.id, identity.avatar, new Date().toISOString(), existing.id);
    return db.prepare("SELECT * FROM users WHERE id = ?").get(existing.id);
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare("INSERT INTO users (id,email,password_hash,full_name,avatar_url,provider,provider_id,role,is_active,created_at,updated_at,student_code) VALUES (?, ?, NULL, ?, ?, ?, ?, 'STUDENT', 1, ?, ?, ?)")
    .run(id, identity.email, identity.name, identity.avatar, provider, identity.id, now, now, createStudentCode(db));
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}

export { verifyAccess, requireRoles };
