import "dotenv/config";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { createAuthRouter } from "./auth.js";
import { createBusinessRouter, initializeBusinessSchema } from "./business.js";

const here = dirname(fileURLToPath(import.meta.url));
const dbPath = resolve(process.env.AUTH_DB_PATH || `${here}/data/auth.sqlite`);
mkdirSync(dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NULL,
    full_name TEXT NOT NULL,
    avatar_url TEXT NULL,
    provider TEXT NOT NULL CHECK (provider IN ('local','google')),
    provider_id TEXT NULL,
    role TEXT NOT NULL CHECK (role IN ('ADMIN','TEACHER','STUDENT','PARENT')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    CHECK ((provider = 'local' AND provider_id IS NULL) OR (provider <> 'local' AND provider_id IS NOT NULL))
  );
  CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email COLLATE NOCASE);
  CREATE UNIQUE INDEX IF NOT EXISTS users_provider_identity_unique ON users(provider, provider_id) WHERE provider_id IS NOT NULL;
  CREATE TABLE IF NOT EXISTS refresh_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    revoked_at TEXT NULL
  );
  CREATE INDEX IF NOT EXISTS refresh_sessions_user_id_idx ON refresh_sessions(user_id);
`);
initializeBusinessSchema(db);

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", Number(process.env.TRUST_PROXY || 0));
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "16kb", strict: true }));
app.use((req, res, next) => {
  if (req.path.startsWith("/api/auth") && req.method !== "GET" && (!req.body || typeof req.body !== "object" || Array.isArray(req.body)))
    return res.status(400).json({ error: "A JSON object request body is required" });
  next();
});
app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: (req) => req.method === "GET" && req.path === "/config",
}), createAuthRouter(db));
app.use("/api", rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: "draft-8", legacyHeaders: false }), createBusinessRouter(db));
app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Malformed JSON" });
  console.error("Unhandled request error", err);
  return res.status(500).json({ error: "Internal server error" });
});

const accessSecret = process.env.JWT_ACCESS_SECRET;
if (!accessSecret || accessSecret.length < 32) {
  console.error("JWT_ACCESS_SECRET must be configured with at least 32 characters");
  process.exit(1);
}
if (process.env.NODE_ENV === "production" && !process.env.TURNSTILE_SECRET_KEY) {
  console.error("TURNSTILE_SECRET_KEY must be configured in production");
  process.exit(1);
}
const port = Number(process.env.API_PORT || 3001);
const server = app.listen(port, () => console.log(`PlavSky auth API listening on port ${port}`));
function shutdown() {
  server.close(() => { db.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
