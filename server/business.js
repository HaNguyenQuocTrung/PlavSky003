import crypto from "node:crypto";
import express from "express";
import { verifyAccess, requireRoles } from "./auth.js";
import { paths as learningPaths } from "../src/data/learningData.js";
import { BusinessService } from "./businessService.js";

const now = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();
const json = (value, fallback = {}) => {
  if (value == null) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
};
const clean = (value, max = 500) => typeof value === "string" ? value.trim().slice(0, max) : "";
const parseList = (value) => Array.isArray(value) ? value : [];
const roleIs = (req, ...roles) => roles.includes(req.user.role);
const forbidden = (res) => res.status(403).json({ error: { code: "FORBIDDEN", message: "You do not have access to this resource." } });
const notFound = (res, kind = "Resource") => res.status(404).json({ error: { code: "NOT_FOUND", message: `${kind} not found.` } });
const bad = (res, message, code = "VALIDATION_ERROR") => res.status(400).json({ error: { code, message } });
const ok = (res, data, status = 200, meta) => res.status(status).json({ data, ...(meta ? { meta } : {}) });

export function initializeBusinessSchema(db) {
  const userColumns = new Set(db.prepare("PRAGMA table_info(users)").all().map((column) => column.name));
  if (!userColumns.has("metadata_json")) db.exec("ALTER TABLE users ADD COLUMN metadata_json TEXT NOT NULL DEFAULT '{}'");
  if (!userColumns.has("student_code")) db.exec("ALTER TABLE users ADD COLUMN student_code TEXT NULL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS registration_codes (
      id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, role TEXT NOT NULL CHECK(role IN ('STUDENT','TEACHER','PARENT')),
      cohort TEXT NULL, classroom_id TEXT NULL REFERENCES classrooms(id), max_uses INTEGER NOT NULL DEFAULT 1 CHECK(max_uses > 0),
      use_count INTEGER NOT NULL DEFAULT 0 CHECK(use_count >= 0), status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked','expired','exhausted')),
      expires_at TEXT NULL, created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS registration_codes_status_exp_idx ON registration_codes(status, expires_at);
    CREATE TABLE IF NOT EXISTS registration_code_redemptions (
      id TEXT PRIMARY KEY, code_id TEXT NOT NULL REFERENCES registration_codes(id), user_id TEXT NOT NULL REFERENCES users(id), redeemed_at TEXT NOT NULL,
      UNIQUE(code_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS classrooms (
      id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, subject TEXT NOT NULL,
      grade_level TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
      cohort TEXT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS classrooms_teacher_status_idx ON classrooms(teacher_id,status);
    CREATE UNIQUE INDEX IF NOT EXISTS users_student_code_unique ON users(student_code) WHERE student_code IS NOT NULL;
    CREATE TABLE IF NOT EXISTS classroom_enrollments (
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE, student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','removed')), enrolled_at TEXT NOT NULL, created_by TEXT NOT NULL REFERENCES users(id),
      PRIMARY KEY(classroom_id,student_id)
    );
    CREATE INDEX IF NOT EXISTS enrollments_student_status_idx ON classroom_enrollments(student_id,status);
    CREATE TABLE IF NOT EXISTS learning_modules (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, domain TEXT NOT NULL DEFAULT '', level TEXT NOT NULL DEFAULT '', duration TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS learning_lessons (
      id TEXT PRIMARY KEY, module_id TEXT NOT NULL REFERENCES learning_modules(id) ON DELETE CASCADE, title TEXT NOT NULL,
      duration TEXT NOT NULL DEFAULT '', content TEXT NOT NULL DEFAULT '', code TEXT NOT NULL DEFAULT '', steps_json TEXT NOT NULL DEFAULT '[]',
      check_json TEXT NULL, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS lesson_progress (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, lesson_id TEXT NOT NULL REFERENCES learning_lessons(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'in-progress' CHECK(status IN ('in-progress','completed')), progress_json TEXT NOT NULL DEFAULT '{}',
      score REAL NULL, completed_at TEXT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(user_id,lesson_id)
    );
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY, creator_id TEXT NOT NULL REFERENCES users(id), type TEXT NOT NULL CHECK(type IN ('Multiple Choice','True / False','Short Answer')),
      question TEXT NOT NULL, choices_json TEXT NOT NULL DEFAULT '[]', correct_answer TEXT NOT NULL, explanation TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL, level TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL, difficulty TEXT NOT NULL CHECK(difficulty IN ('Easy','Medium','Hard')),
      tags_json TEXT NOT NULL DEFAULT '[]', archived INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS questions_filter_idx ON questions(subject,topic,difficulty,archived);
    CREATE TABLE IF NOT EXISTS assignments (
      id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL REFERENCES users(id), classroom_id TEXT NOT NULL REFERENCES classrooms(id), title TEXT NOT NULL,
      instructions TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
      start_at TEXT NULL, due_at TEXT NULL, allow_late INTEGER NOT NULL DEFAULT 0, total_points REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS assignments_teacher_status_idx ON assignments(teacher_id,status);
    CREATE INDEX IF NOT EXISTS assignments_class_due_idx ON assignments(classroom_id,due_at);
    CREATE TABLE IF NOT EXISTS assignment_recipients (
      assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE, student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL, PRIMARY KEY(assignment_id,student_id)
    );
    CREATE INDEX IF NOT EXISTS assignment_recipients_student_idx ON assignment_recipients(student_id,assignment_id);
    CREATE TABLE IF NOT EXISTS assignment_questions (
      assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE, question_id TEXT NULL REFERENCES questions(id) ON DELETE SET NULL,
      position INTEGER NOT NULL, snapshot_json TEXT NOT NULL, points REAL NOT NULL CHECK(points >= 0), PRIMARY KEY(assignment_id,position)
    );
    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY, assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE, student_id TEXT NOT NULL REFERENCES users(id),
      answers_json TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('in-progress','submitted','graded')),
      score REAL NULL, total_points REAL NOT NULL, feedback TEXT NOT NULL DEFAULT '', submitted_at TEXT NULL, graded_at TEXT NULL,
      graded_by TEXT NULL REFERENCES users(id), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(assignment_id,student_id)
    );
    CREATE INDEX IF NOT EXISTS submissions_student_idx ON submissions(student_id,status);
    CREATE TABLE IF NOT EXISTS goals (
      id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, student_id TEXT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_by TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', type TEXT NOT NULL CHECK(type IN ('path','lessons','quiz')),
      target_path_id TEXT NULL, target_count INTEGER NULL, deadline TEXT NULL, progress REAL NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
      status TEXT NOT NULL DEFAULT 'not-started' CHECK(status IN ('not-started','in-progress','completed','overdue')),
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT NULL
    );
    CREATE INDEX IF NOT EXISTS goals_owner_idx ON goals(owner_id,student_id,status);
    CREATE TABLE IF NOT EXISTS parent_student_links (
      parent_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','disconnected')),
      requested_at TEXT NOT NULL, updated_at TEXT NOT NULL, approved_by TEXT NULL REFERENCES users(id), PRIMARY KEY(parent_id,student_id)
    );
    CREATE INDEX IF NOT EXISTS parent_links_student_idx ON parent_student_links(student_id,status);
  `);
  const missingStudentCodes = db.prepare("SELECT id FROM users WHERE role='STUDENT' AND student_code IS NULL").all();
  const assignStudentCode = db.prepare("UPDATE users SET student_code=? WHERE id=? AND student_code IS NULL");
  for (const user of missingStudentCodes) {
    let code;
    do { code = `PPSE${String(new Date().getFullYear()).slice(-2)}${String(crypto.randomInt(0,10000)).padStart(4,"0")}`; }
    while (db.prepare("SELECT 1 FROM users WHERE student_code=?").get(code));
    assignStudentCode.run(code,user.id);
  }
  const seedModule = db.prepare("INSERT OR IGNORE INTO learning_modules(id,title,domain,level,duration,color,description,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)");
  const seedLesson = db.prepare("INSERT OR IGNORE INTO learning_lessons(id,module_id,title,duration,content,code,steps_json,check_json,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)");
  learningPaths.forEach((path, index) => {
    const stamp = now();
    seedModule.run(path.id, path.title, path.domain || "", path.level || "", path.duration || "", path.color || "", path.description || "", index, stamp, stamp);
    (path.lessons || []).forEach((lesson, lessonIndex) => seedLesson.run(lesson.id, path.id, lesson.title, lesson.time || "", lesson.content || "", lesson.code || "", JSON.stringify(lesson.steps || lesson.tasks || []), lesson.check ? JSON.stringify(lesson.check) : null, lessonIndex, stamp, stamp));
  });
}

function transaction(db, work) {
  db.exec("BEGIN IMMEDIATE");
  try { const result = work(); db.exec("COMMIT"); return result; }
  catch (error) { db.exec("ROLLBACK"); throw error; }
}

function pageParams(req) {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
  return { page, limit, offset: (page - 1) * limit };
}

function questionView(row, includeAnswer = true) {
  if (!row) return null;
  return { id: row.id, type: row.type, question: row.question, choices: json(row.choices_json, []), ...(includeAnswer ? { correctAnswer: row.correct_answer, explanation: row.explanation } : {}), subject: row.subject, level: row.level, topic: row.topic, difficulty: row.difficulty, tags: json(row.tags_json, []), creatorId: row.creator_id, archived: Boolean(row.archived), createdAt: row.created_at, updatedAt: row.updated_at };
}

export function createBusinessRouter(db) {
  const router = express.Router();
  const service = new BusinessService(db);
  const auth = (req, res, next) => verifyAccess(db, req, res, next);
  const admin = [auth, requireRoles("ADMIN")];
  const teacher = [auth, requireRoles("ADMIN", "TEACHER")];

  // Profiles and registration codes
  router.get("/users/me", auth, (req, res) => {
    const user = db.prepare("SELECT id,email,full_name,avatar_url,provider,role,is_active,metadata_json,student_code,created_at,updated_at FROM users WHERE id=?").get(req.user.id);
    return ok(res, { ...user, metadata: json(user.metadata_json, {}), studentCode: user.student_code });
  });
  router.get("/users/me/parent-links", ...[auth,requireRoles("STUDENT")], (req,res) => ok(res,db.prepare("SELECT u.id parentId,u.full_name parentName,u.email,l.status,l.requested_at requestedAt,l.updated_at updatedAt FROM parent_student_links l JOIN users u ON u.id=l.parent_id WHERE l.student_id=? ORDER BY l.requested_at DESC").all(req.user.id)));
  router.patch("/users/me/parent-links/:parentId", ...[auth,requireRoles("STUDENT")], (req,res) => {if(!["approved","rejected"].includes(req.body.status))return bad(res,"status must be approved or rejected.");const result=db.prepare("UPDATE parent_student_links SET status=?,approved_by=?,updated_at=? WHERE parent_id=? AND student_id=? AND status='pending'").run(req.body.status,req.user.id,now(),req.params.parentId,req.user.id);if(!result.changes)return notFound(res,"Pending parent link");return ok(res,{status:req.body.status});});
  router.patch("/users/me", auth, (req, res) => {
    const allowed = ["full_name", "avatar_url", "metadata"];
    if (Object.keys(req.body).some((key) => !allowed.includes(key))) return bad(res, "Only full_name, avatar_url, and metadata can be updated.");
    const name = req.body.full_name === undefined ? undefined : clean(req.body.full_name, 120);
    const avatar = req.body.avatar_url === undefined ? undefined : (req.body.avatar_url === null ? null : clean(req.body.avatar_url, 2048));
    if (name !== undefined && !name) return bad(res, "full_name cannot be empty.");
    if (avatar && !/^https:\/\//i.test(avatar)) return bad(res, "avatar_url must use HTTPS.");
    const current = db.prepare("SELECT metadata_json FROM users WHERE id=?").get(req.user.id);
    const metadata = req.body.metadata === undefined ? json(current.metadata_json, {}) : req.body.metadata;
    if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return bad(res, "metadata must be a JSON object.");
    db.prepare("UPDATE users SET full_name=COALESCE(?,full_name), avatar_url=CASE WHEN ? THEN ? ELSE avatar_url END, metadata_json=?, updated_at=? WHERE id=?")
      .run(name ?? null, req.body.avatar_url !== undefined ? 1 : 0, avatar, JSON.stringify(metadata), now(), req.user.id);
    return ok(res, { updated: true });
  });

  router.post("/admin/registration-codes", ...admin, (req, res) => {
    const role = clean(req.body.role || "TEACHER", 20).toUpperCase();
    const maxUses = Number(req.body.maxUses ?? 1);
    if (!["STUDENT", "TEACHER", "PARENT"].includes(role) || !Number.isInteger(maxUses) || maxUses < 1 || maxUses > 10000) return bad(res, "role or maxUses is invalid.");
    const expiryInput = req.body.expiresAt || (req.body.expiresOn ? `${req.body.expiresOn}T23:59:59.999Z` : null);
    const expiryDate = expiryInput ? new Date(expiryInput) : null;
    if (expiryInput && (Number.isNaN(expiryDate.getTime()) || expiryDate.getTime() <= Date.now())) return bad(res, "expiresAt/expiresOn must be a future date.");
    const expiresAt = expiryDate?.toISOString() || null;
    const classroomId = clean(req.body.classroomId, 100) || null;
    if (classroomId && (role !== "STUDENT" || !db.prepare("SELECT 1 FROM classrooms WHERE id=?").get(classroomId))) return bad(res, "classroomId must reference an existing classroom and can only be used for STUDENT codes.");
    const code = `PP${role.slice(0,2)}-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    const id = uuid(), stamp = now();
    db.prepare("INSERT INTO registration_codes(id,code,role,cohort,classroom_id,max_uses,expires_at,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)")
      .run(id, code, role, clean(req.body.cohort, 100) || null, classroomId, maxUses, expiresAt, req.user.id, stamp, stamp);
    return ok(res, { id, code, role, cohort: clean(req.body.cohort, 100) || null, classroomId, maxUses, useCount: 0, usageCount: 0, status: "active", expiresAt, expiresOn: expiresAt?.slice(0,10) || null, createdAt: stamp }, 201);
  });
  router.get("/admin/registration-codes", ...admin, (req, res) => {
    db.prepare("UPDATE registration_codes SET status='expired',updated_at=? WHERE status='active' AND expires_at IS NOT NULL AND expires_at<=?").run(now(), now());
    const { page, limit, offset } = pageParams(req);
    const status = clean(req.query.status, 20);
    const role = clean(req.query.role, 20).toUpperCase();
    const where = []; const params = [];
    if (["active","revoked","expired","exhausted"].includes(status)) { where.push("status=?"); params.push(status); }
    if (["STUDENT","TEACHER","PARENT"].includes(role)) { where.push("role=?"); params.push(role); }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const rows = db.prepare(`SELECT * FROM registration_codes ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
    const total = db.prepare(`SELECT COUNT(*) n FROM registration_codes ${clause}`).get(...params).n;
    return ok(res, rows.map((r) => ({ id:r.id, code:r.code, role:r.role, cohort:r.cohort, classroomId:r.classroom_id, maxUses:r.max_uses, useCount:r.use_count, usageCount:r.use_count, status:r.status, expiresAt:r.expires_at, expiresOn:r.expires_at?.slice(0,10)||null, createdAt:r.created_at, usages:db.prepare("SELECT u.email,rc.redeemed_at used_at FROM registration_code_redemptions rc JOIN users u ON u.id=rc.user_id WHERE rc.code_id=? ORDER BY rc.redeemed_at").all(r.id).map((usage)=>({email:usage.email,usedAt:usage.used_at})) })), 200, { page, limit, total });
  });
  router.patch("/admin/registration-codes/:id", ...admin, (req, res) => {
    const code = db.prepare("SELECT * FROM registration_codes WHERE id=?").get(req.params.id);
    if (!code) return notFound(res, "Registration code");
    if (req.body.status !== "revoked" && req.body.status !== "expired") return bad(res, "status must be revoked or expired.");
    db.prepare("UPDATE registration_codes SET status=?,updated_at=? WHERE id=?").run(req.body.status, now(), code.id);
    return ok(res, { id: code.id, status: req.body.status });
  });
  router.post("/auth/redeem-code", auth, (req, res) => {
    try {
      return ok(res, service.redeemRegistrationCode(req.user.id, clean(req.body.code, 80)));
    } catch (error) { return res.status(error.status || 409).json({ error: { code: "CODE_REDEMPTION_FAILED", message: error.message } }); }
  });

  // Classrooms and roster
  router.get("/classrooms", auth, (req, res) => {
    let rows;
    if (req.user.role === "ADMIN") rows = db.prepare("SELECT * FROM classrooms ORDER BY created_at DESC").all();
    else if (req.user.role === "TEACHER") rows = db.prepare("SELECT * FROM classrooms WHERE teacher_id=? ORDER BY created_at DESC").all(req.user.id);
    else rows = db.prepare("SELECT c.* FROM classrooms c JOIN classroom_enrollments e ON e.classroom_id=c.id WHERE e.student_id=? AND e.status='active' ORDER BY c.created_at DESC").all(req.user.id);
    return ok(res, rows.map((r) => ({ id:r.id, teacherId:r.teacher_id, name:r.name, subject:r.subject, gradeLevel:r.grade_level, description:r.description, status:r.status, cohort:r.cohort, createdAt:r.created_at, updatedAt:r.updated_at })));
  });
  router.post("/classrooms", ...teacher, (req, res) => {
    const name=clean(req.body.name,120), subject=clean(req.body.subject,120), grade=clean(req.body.gradeLevel,80), description=clean(req.body.description,2000);
    if (!name || !subject || !grade || !description) return bad(res,"name, subject, gradeLevel, and description are required.");
    const id=uuid(), stamp=now(); db.prepare("INSERT INTO classrooms(id,teacher_id,name,subject,grade_level,description,cohort,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)").run(id,req.user.id,name,subject,grade,description,clean(req.body.cohort,100)||null,stamp,stamp);
    return ok(res,{id,teacherId:req.user.id,name,subject,gradeLevel:grade,description,status:"active",createdAt:stamp,updatedAt:stamp},201);
  });
  const getClass = (req) => db.prepare("SELECT * FROM classrooms WHERE id=?").get(req.params.id);
  const canManageClass = (req, c) => !!c && (req.user.role === "ADMIN" || (req.user.role === "TEACHER" && c.teacher_id === req.user.id));
  router.get("/classrooms/:id", auth, (req,res) => { const c=getClass(req); if(!c)return notFound(res,"Classroom"); if(!canManageClass(req,c) && !(req.user.role==="STUDENT" && db.prepare("SELECT 1 FROM classroom_enrollments WHERE classroom_id=? AND student_id=? AND status='active'").get(c.id,req.user.id))) return forbidden(res); return ok(res,{id:c.id,teacherId:c.teacher_id,name:c.name,subject:c.subject,gradeLevel:c.grade_level,description:c.description,status:c.status,cohort:c.cohort,createdAt:c.created_at,updatedAt:c.updated_at}); });
  router.patch("/classrooms/:id", ...teacher, (req,res) => { const c=getClass(req); if(!c)return notFound(res,"Classroom"); if(!canManageClass(req,c))return forbidden(res); const map={name:"name",subject:"subject",gradeLevel:"grade_level",description:"description",status:"status",cohort:"cohort"}; const updates=Object.entries(map).filter(([key])=>req.body[key]!==undefined); if(updates.some(([k])=>["name","subject","gradeLevel"].includes(k)&&!clean(req.body[k])))return bad(res,"Class fields cannot be empty."); if(req.body.status!==undefined&&!['active','archived'].includes(req.body.status))return bad(res,"Invalid classroom status."); if(!updates.length)return bad(res,"No supported fields provided."); const sets=updates.map(([,col])=>`${col}=?`); const vals=updates.map(([k])=>req.body[k]===null?null:clean(String(req.body[k]),2000)); sets.push("updated_at=?"); vals.push(now(),c.id); db.prepare(`UPDATE classrooms SET ${sets.join(",")} WHERE id=?`).run(...vals); return ok(res,{updated:true}); });
  router.delete("/classrooms/:id", ...teacher, (req,res) => { const c=getClass(req); if(!c)return notFound(res,"Classroom"); if(!canManageClass(req,c))return forbidden(res); db.prepare("UPDATE classrooms SET status='archived',updated_at=? WHERE id=?").run(now(),c.id); return res.status(204).end(); });
  router.get("/students", auth, (req,res) => { if(!["ADMIN","TEACHER"].includes(req.user.role))return forbidden(res); const {page,limit,offset}=pageParams(req); const rows=req.user.role==="ADMIN"?db.prepare("SELECT id,email,full_name,student_code,is_active,created_at FROM users WHERE role='STUDENT' ORDER BY full_name LIMIT ? OFFSET ?").all(limit,offset):db.prepare("SELECT DISTINCT u.id,u.email,u.full_name,u.student_code,u.is_active,u.created_at FROM users u JOIN classroom_enrollments e ON e.student_id=u.id JOIN classrooms c ON c.id=e.classroom_id WHERE u.role='STUDENT' AND c.teacher_id=? AND e.status='active' ORDER BY u.full_name LIMIT ? OFFSET ?").all(req.user.id,limit,offset); return ok(res,rows,200,{page,limit}); });
  router.get("/classrooms/:id/students", ...teacher, (req,res) => { const c=getClass(req); if(!c)return notFound(res,"Classroom"); if(!canManageClass(req,c))return forbidden(res); const rows=db.prepare("SELECT u.id,u.email,u.full_name,u.student_code,e.status,e.enrolled_at FROM users u JOIN classroom_enrollments e ON e.student_id=u.id WHERE e.classroom_id=? AND e.status='active' ORDER BY u.full_name").all(c.id); return ok(res,rows); });
  router.post("/classrooms/:id/students", ...teacher, (req,res) => { const c=getClass(req); if(!c)return notFound(res,"Classroom"); if(!canManageClass(req,c))return forbidden(res); if(c.status!=="active")return bad(res,"Students can only be enrolled in active classrooms."); const ids=Array.isArray(req.body.studentIds)?req.body.studentIds:[req.body.studentId]; if(!ids.length||ids.length>200||ids.some((x)=>typeof x!=="string"))return bad(res,"studentId or studentIds (up to 200) is required."); try{return ok(res,service.enrollStudents({classroomId:c.id,studentIds:ids,actorId:req.user.id}),201);}catch(e){return res.status(e.status||409).json({error:{code:"ENROLLMENT_FAILED",message:e.message}});} });
  router.delete("/classrooms/:id/students/:studentId", ...teacher, (req,res) => { const c=getClass(req);if(!c)return notFound(res,"Classroom");if(!canManageClass(req,c))return forbidden(res);const result=db.prepare("UPDATE classroom_enrollments SET status='removed' WHERE classroom_id=? AND student_id=? AND status='active'").run(c.id,req.params.studentId);if(!result.changes)return notFound(res,"Enrollment");return res.status(204).end(); });

  // Learning modules, lessons, and progress
  router.get("/learning/modules", auth, (_req,res) => { const modules=db.prepare("SELECT * FROM learning_modules WHERE published=1 ORDER BY sort_order,title").all().map((m)=>({...m,lessons:db.prepare("SELECT id,title,duration,sort_order FROM learning_lessons WHERE module_id=? ORDER BY sort_order").all(m.id)})); return ok(res,modules); });
  router.get("/learning/lessons/:id", auth, (req,res) => { const l=db.prepare("SELECT l.*,m.title module_title FROM learning_lessons l JOIN learning_modules m ON m.id=l.module_id WHERE l.id=? AND m.published=1").get(req.params.id);if(!l)return notFound(res,"Lesson");return ok(res,{id:l.id,moduleId:l.module_id,moduleTitle:l.module_title,title:l.title,duration:l.duration,content:l.content,code:l.code,steps:json(l.steps_json,[]),check:json(l.check_json,null)}); });
  router.post("/learning/lessons/:id/steps", auth, (req,res) => {const l=db.prepare("SELECT id,steps_json FROM learning_lessons WHERE id=?").get(req.params.id);if(!l)return notFound(res,"Lesson");const steps=json(l.steps_json,[]);const step=steps.find((item,index)=>String(item.id??index)===String(req.body.stepId));if(!step)return notFound(res,"Lesson step");const expected=step.expectedAnswer??step.answer??step.solution;const passed=expected===undefined?req.body.completed===true:String(req.body.answer??"").trim().toLowerCase()===String(expected).trim().toLowerCase();if(!passed)return ok(res,{passed:false,stepId:req.body.stepId});const prior=db.prepare("SELECT progress_json FROM lesson_progress WHERE user_id=? AND lesson_id=?").get(req.user.id,l.id);const progress=json(prior?.progress_json,{});const completed=new Set(parseList(progress.completedStepIds));completed.add(String(req.body.stepId));const next={...progress,completedStepIds:[...completed]};const stamp=now();db.prepare("INSERT INTO lesson_progress(user_id,lesson_id,status,progress_json,updated_at) VALUES(?,?,'in-progress',?,?) ON CONFLICT(user_id,lesson_id) DO UPDATE SET progress_json=excluded.progress_json,updated_at=excluded.updated_at").run(req.user.id,l.id,JSON.stringify(next),stamp);return ok(res,{passed:true,stepId:req.body.stepId,completedStepIds:next.completedStepIds});});
  router.post("/learning/lessons/:id/progress", auth, (req,res) => { const l=db.prepare("SELECT id FROM learning_lessons WHERE id=?").get(req.params.id);if(!l)return notFound(res,"Lesson"); const progress=req.body.progress&&typeof req.body.progress==="object"?req.body.progress:{}; const status=req.body.status==="completed"?"completed":"in-progress"; const score=req.body.score===undefined?null:Number(req.body.score);if(score!==null&&(!Number.isFinite(score)||score<0||score>100))return bad(res,"score must be from 0 to 100.");const stamp=now();db.prepare("INSERT INTO lesson_progress(user_id,lesson_id,status,progress_json,score,completed_at,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,lesson_id) DO UPDATE SET status=excluded.status,progress_json=excluded.progress_json,score=COALESCE(excluded.score,lesson_progress.score),completed_at=CASE WHEN excluded.status='completed' THEN COALESCE(lesson_progress.completed_at,excluded.completed_at) ELSE NULL END,updated_at=excluded.updated_at").run(req.user.id,l.id,status,JSON.stringify(progress),score,status==="completed"?stamp:null,stamp);return ok(res,{lessonId:l.id,status,progress,score,completedAt:status==="completed"?stamp:null,updatedAt:stamp}); });

  // Question bank
  router.get("/questions", ...teacher, (req,res) => { const {page,limit,offset}=pageParams(req);const filters=[],args=[];if(req.query.topic){filters.push("topic=?");args.push(clean(req.query.topic,120));}if(req.query.subject){filters.push("subject=?");args.push(clean(req.query.subject,120));}if(["Easy","Medium","Hard"].includes(req.query.difficulty)){filters.push("difficulty=?");args.push(req.query.difficulty);}if(req.query.type){filters.push("type=?");args.push(clean(req.query.type,40));}if(req.query.tag){filters.push("EXISTS(SELECT 1 FROM json_each(tags_json) WHERE value=?)");args.push(clean(req.query.tag,80));}if(req.query.archived!=="true")filters.push("archived=0");if(req.user.role==="TEACHER"){filters.push("creator_id=?");args.push(req.user.id);}const clause=filters.length?`WHERE ${filters.join(" AND ")}`:"";const rows=db.prepare(`SELECT * FROM questions ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...args,limit,offset);return ok(res,rows.map(questionView),200,{page,limit,total:db.prepare(`SELECT COUNT(*) n FROM questions ${clause}`).get(...args).n}); });
  router.post("/questions", ...teacher, (req,res) => { const v=validateQuestion(req.body);if(v.error)return bad(res,v.error);const id=uuid(),stamp=now();db.prepare("INSERT INTO questions(id,creator_id,type,question,choices_json,correct_answer,explanation,subject,level,topic,difficulty,tags_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id,req.user.id,v.value.type,v.value.question,JSON.stringify(v.value.choices),v.value.correctAnswer,v.value.explanation,v.value.subject,v.value.level,v.value.topic,v.value.difficulty,JSON.stringify(v.value.tags),stamp,stamp);return ok(res,questionView(db.prepare("SELECT * FROM questions WHERE id=?").get(id)),201); });
  router.patch("/questions/:id", ...teacher, (req,res) => { const row=db.prepare("SELECT * FROM questions WHERE id=?").get(req.params.id);if(!row)return notFound(res,"Question");if(req.user.role!=="ADMIN"&&row.creator_id!==req.user.id)return forbidden(res);if(req.body.archived!==undefined){if(typeof req.body.archived!=="boolean")return bad(res,"archived must be boolean.");db.prepare("UPDATE questions SET archived=?,updated_at=? WHERE id=?").run(req.body.archived?1:0,now(),row.id);return ok(res,{id:row.id,archived:req.body.archived});}const merged={type:req.body.type??row.type,question:req.body.question??row.question,choices:req.body.choices??json(row.choices_json,[]),correctAnswer:req.body.correctAnswer??row.correct_answer,explanation:req.body.explanation??row.explanation,subject:req.body.subject??row.subject,level:req.body.level??row.level,topic:req.body.topic??row.topic,difficulty:req.body.difficulty??row.difficulty,tags:req.body.tags??json(row.tags_json,[])};const v=validateQuestion(merged);if(v.error)return bad(res,v.error);db.prepare("UPDATE questions SET type=?,question=?,choices_json=?,correct_answer=?,explanation=?,subject=?,level=?,topic=?,difficulty=?,tags_json=?,updated_at=? WHERE id=?").run(v.value.type,v.value.question,JSON.stringify(v.value.choices),v.value.correctAnswer,v.value.explanation,v.value.subject,v.value.level,v.value.topic,v.value.difficulty,JSON.stringify(v.value.tags),now(),row.id);return ok(res,questionView(db.prepare("SELECT * FROM questions WHERE id=?").get(row.id))); });
  router.delete("/questions/:id", ...teacher, (req,res) => { const row=db.prepare("SELECT * FROM questions WHERE id=?").get(req.params.id);if(!row)return notFound(res,"Question");if(req.user.role!=="ADMIN"&&row.creator_id!==req.user.id)return forbidden(res);db.prepare("UPDATE questions SET archived=1,updated_at=? WHERE id=?").run(now(),row.id);return res.status(204).end(); });

  // Assignments, submissions, and grading
  router.post("/assignments", ...teacher, (req,res) => { const classId=clean(req.body.classroomId||req.body.classId,100);const c=db.prepare("SELECT * FROM classrooms WHERE id=?").get(classId);if(!c)return notFound(res,"Classroom");if(!canManageClass(req,c))return forbidden(res);const title=clean(req.body.title,160);const ids=Array.isArray(req.body.questions)?req.body.questions:(Array.isArray(req.body.questionSelections)?req.body.questionSelections:[]);const recipients=req.body.studentIds;if(recipients!==undefined&&(!Array.isArray(recipients)||!recipients.length||recipients.length>200||recipients.some((x)=>typeof x!=="string")))return bad(res,"studentIds must contain 1–200 student IDs.");if(!title||!ids.length||ids.length>100)return bad(res,"title and 1–100 question entries are required.");const id=uuid(),stamp=now();const startAt=req.body.startAt||req.body.startDate||null,dueAt=req.body.dueAt||req.body.dueDate||null;const startMs=startAt?Date.parse(startAt):null,dueMs=dueAt?Date.parse(dueAt):null;if((startAt&&Number.isNaN(startMs))||(dueAt&&Number.isNaN(dueMs))||(startMs!==null&&dueMs!==null&&dueMs<startMs))return bad(res,"startAt and dueAt must be valid dates and dueAt cannot precede startAt.");try{transaction(db,()=>{db.prepare("INSERT INTO assignments(id,teacher_id,classroom_id,title,instructions,status,start_at,due_at,allow_late,total_points,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(id,req.user.id,c.id,title,clean(req.body.instructions,4000),req.body.status==="published"?"published":"draft",startAt,dueAt,req.body.allowLateSubmissions?1:0,0,stamp,stamp);let total=0;ids.forEach((entry,index)=>{const q=db.prepare("SELECT * FROM questions WHERE id=? AND archived=0").get(entry.questionId);if(!q)throw new Error("Question not found or archived.");if(req.user.role!=="ADMIN"&&q.creator_id!==req.user.id)throw Object.assign(new Error("Teachers may assign only their own questions."),{status:403});const pts=Number(entry.points??1);if(!Number.isFinite(pts)||pts<=0)throw new Error("Question points must be positive.");total+=pts;const snapshot={...questionView(q),questionId:q.id,correctAnswer:q.correct_answer};db.prepare("INSERT INTO assignment_questions(assignment_id,question_id,position,snapshot_json,points) VALUES(?,?,?,?,?)").run(id,q.id,index,JSON.stringify(snapshot),pts);});if(recipients){for(const studentId of [...new Set(recipients)]){if(!db.prepare("SELECT 1 FROM classroom_enrollments WHERE classroom_id=? AND student_id=? AND status='active'").get(c.id,studentId))throw new Error(`Student ${studentId} is not enrolled in this classroom.`);db.prepare("INSERT INTO assignment_recipients(assignment_id,student_id,created_at) VALUES(?,?,?)").run(id,studentId,stamp);}}db.prepare("UPDATE assignments SET total_points=? WHERE id=?").run(total,id);});}catch(e){return res.status(e.status||400).json({error:{code:"ASSIGNMENT_CREATE_FAILED",message:e.message}});}return ok(res,assignmentView(db,id,req.user),201); });
  router.patch("/assignments/:id", ...teacher, (req,res) => { const a=db.prepare("SELECT * FROM assignments WHERE id=?").get(req.params.id);if(!a)return notFound(res,"Assignment");if(req.user.role!=="ADMIN"&&a.teacher_id!==req.user.id)return forbidden(res);if(db.prepare("SELECT 1 FROM submissions WHERE assignment_id=? LIMIT 1").get(a.id))return bad(res,"Assignments cannot be changed after a student has submitted.","ASSIGNMENT_LOCKED");const title=clean(req.body.title??a.title,160);const classId=clean(req.body.classroomId||req.body.classId||a.classroom_id,100);const c=db.prepare("SELECT * FROM classrooms WHERE id=?").get(classId);if(!c)return notFound(res,"Classroom");if(!canManageClass(req,c))return forbidden(res);const entries=req.body.questions??req.body.questionSelections;const at=now();try{transaction(db,()=>{db.prepare("UPDATE assignments SET classroom_id=?,title=?,instructions=?,start_at=?,due_at=?,allow_late=?,status=?,updated_at=? WHERE id=?").run(c.id,title,clean(req.body.instructions??a.instructions,4000),req.body.startAt||req.body.startDate||a.start_at,req.body.dueAt||req.body.dueDate||a.due_at,req.body.allowLateSubmissions===undefined?a.allow_late:(req.body.allowLateSubmissions?1:0),["draft","published","archived"].includes(req.body.status)?req.body.status:a.status,at,a.id);if(entries!==undefined){if(!Array.isArray(entries)||!entries.length||entries.length>100)throw new Error("questions must contain 1–100 entries.");db.prepare("DELETE FROM assignment_questions WHERE assignment_id=?").run(a.id);let total=0;entries.forEach((entry,index)=>{const q=db.prepare("SELECT * FROM questions WHERE id=? AND archived=0").get(entry.questionId);if(!q)throw new Error("Question not found or archived.");if(req.user.role!=="ADMIN"&&q.creator_id!==req.user.id)throw Object.assign(new Error("Teachers may assign only their own questions."),{status:403});const points=Number(entry.points??1);if(!Number.isFinite(points)||points<=0)throw new Error("Question points must be positive.");total+=points;db.prepare("INSERT INTO assignment_questions(assignment_id,question_id,position,snapshot_json,points) VALUES(?,?,?,?,?)").run(a.id,q.id,index,JSON.stringify({...questionView(q),questionId:q.id,correctAnswer:q.correct_answer}),points);});db.prepare("UPDATE assignments SET total_points=? WHERE id=?").run(total,a.id);}});}catch(e){return res.status(e.status||400).json({error:{code:"ASSIGNMENT_UPDATE_FAILED",message:e.message}});}return ok(res,assignmentView(db,a.id,req.user)); });
  router.get("/assignments", auth, (req,res) => { let rows;if(req.user.role==="ADMIN")rows=db.prepare("SELECT * FROM assignments ORDER BY created_at DESC").all();else if(req.user.role==="TEACHER")rows=db.prepare("SELECT * FROM assignments WHERE teacher_id=? ORDER BY created_at DESC").all(req.user.id);else rows=db.prepare("SELECT DISTINCT a.* FROM assignments a JOIN classroom_enrollments e ON e.classroom_id=a.classroom_id WHERE e.student_id=? AND e.status='active' AND a.status='published' AND (NOT EXISTS(SELECT 1 FROM assignment_recipients ar WHERE ar.assignment_id=a.id) OR EXISTS(SELECT 1 FROM assignment_recipients ar WHERE ar.assignment_id=a.id AND ar.student_id=?)) ORDER BY a.due_at").all(req.user.id,req.user.id);return ok(res,rows.map((a)=>assignmentView(db,a.id,req.user))); });
  router.get("/assignments/:id", auth, (req,res) => {const a=db.prepare("SELECT * FROM assignments WHERE id=?").get(req.params.id);if(!a)return notFound(res,"Assignment");if(!canViewAssignment(db,req.user,a))return forbidden(res);return ok(res,assignmentView(db,a.id,req.user));});
  router.get("/assignments/:id/submissions", auth, (req,res) => {const a=db.prepare("SELECT * FROM assignments WHERE id=?").get(req.params.id);if(!a)return notFound(res,"Assignment");if(req.user.role==="STUDENT"){const own=db.prepare("SELECT id FROM submissions WHERE assignment_id=? AND student_id=?").get(a.id,req.user.id);return own?ok(res,submissionView(db,own.id,true)):notFound(res,"Submission");}if(req.user.role!=="ADMIN"&&a.teacher_id!==req.user.id)return forbidden(res);const rows=db.prepare("SELECT id FROM submissions WHERE assignment_id=? ORDER BY submitted_at").all(a.id);return ok(res,rows.map((row)=>submissionView(db,row.id,true)));});
  router.post("/assignments/:id/submissions", auth, (req,res) => {if(req.user.role!=="STUDENT")return forbidden(res);const a=db.prepare("SELECT * FROM assignments WHERE id=?").get(req.params.id);if(!a)return notFound(res,"Assignment");if(!canViewAssignment(db,req.user,a))return forbidden(res);if(a.start_at&&Date.now()<Date.parse(a.start_at))return bad(res,"Assignment has not started yet.","ASSIGNMENT_NOT_STARTED");if(!a.allow_late&&a.due_at&&Date.now()>Date.parse(a.due_at))return bad(res,"Late submissions are closed.","SUBMISSIONS_CLOSED");const answers=req.body.answers;if(!answers||typeof answers!=="object"||Array.isArray(answers)||Object.values(answers).some((value)=>typeof value!=="string"||value.length>4000))return bad(res,"answers must be an object of short strings keyed by question ID.");const snapshots=db.prepare("SELECT position,snapshot_json,points FROM assignment_questions WHERE assignment_id=? ORDER BY position").all(a.id);let score=0,manual=false;for(const item of snapshots){const q=json(item.snapshot_json,{}),answer=answers[q.questionId];if(q.type==="Short Answer"){manual=true;continue;}if(typeof answer==="string"&&answer.trim().toLowerCase()===String(q.correctAnswer).trim().toLowerCase())score+=item.points;}const stamp=now(),id=uuid(),status=manual?"submitted":"graded";const existing=db.prepare("SELECT id,status FROM submissions WHERE assignment_id=? AND student_id=?").get(a.id,req.user.id);if(existing&&existing.status!=="in-progress")return res.status(409).json({error:{code:"SUBMISSION_LOCKED",message:"This assignment has already been submitted."}});if(existing){db.prepare("UPDATE submissions SET answers_json=?,status=?,score=?,submitted_at=?,graded_at=?,updated_at=? WHERE id=?").run(JSON.stringify(answers),status,score,stamp,manual?null:stamp,stamp,existing.id);return ok(res,submissionView(db,existing.id,false));}db.prepare("INSERT INTO submissions(id,assignment_id,student_id,answers_json,status,score,total_points,submitted_at,graded_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(id,a.id,req.user.id,JSON.stringify(answers),status,score,a.total_points,stamp,manual?null:stamp,stamp,stamp);return ok(res,submissionView(db,id,false),201);});
  router.post("/submissions/:id/grade", ...teacher, (req,res) => {const s=db.prepare("SELECT s.*,a.teacher_id FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE s.id=?").get(req.params.id);if(!s)return notFound(res,"Submission");if(req.user.role!=="ADMIN"&&s.teacher_id!==req.user.id)return forbidden(res);const score=Number(req.body.score);if(!Number.isFinite(score)||score<0||score>s.total_points)return bad(res,"score must be between zero and totalPoints.");const stamp=now();db.prepare("UPDATE submissions SET score=?,feedback=?,status='graded',graded_at=?,graded_by=?,updated_at=? WHERE id=?").run(score,clean(req.body.feedback,4000),stamp,req.user.id,stamp,s.id);return ok(res,submissionView(db,s.id,false));});

  // Goals, teacher analytics, parent scoped read views
  router.get("/goals", auth, (req,res) => {let rows;if(req.user.role==="PARENT")rows=db.prepare("SELECT g.* FROM goals g JOIN parent_student_links l ON l.student_id=g.owner_id WHERE l.parent_id=? AND l.status='approved' UNION ALL SELECT * FROM goals WHERE owner_id=?").all(req.user.id,req.user.id);else rows=db.prepare("SELECT * FROM goals WHERE owner_id=? OR student_id=? ORDER BY created_at DESC").all(req.user.id,req.user.id);return ok(res,rows.map(goalView));});
  router.post("/goals", auth, (req,res) => {const owner=req.user.role==="PARENT"?clean(req.body.studentId,100):req.user.id;if(owner!==req.user.id&&(!db.prepare("SELECT 1 FROM parent_student_links WHERE parent_id=? AND student_id=? AND status='approved'").get(req.user.id,owner)))return forbidden(res);if(!["path","lessons","quiz"].includes(req.body.type)||!clean(req.body.title,160))return bad(res,"Valid title and goal type are required.");const id=uuid(),stamp=now(),count=req.body.targetCount==null?null:Number(req.body.targetCount);if(count!==null&&(!Number.isInteger(count)||count<1))return bad(res,"targetCount must be a positive integer.");db.prepare("INSERT INTO goals(id,owner_id,student_id,created_by,title,description,type,target_path_id,target_count,deadline,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(id,owner===req.user.id?req.user.id:owner,owner===req.user.id?null:owner,req.user.id,clean(req.body.title,160),clean(req.body.description,2000),req.body.type,clean(req.body.targetPathId,100)||null,count,req.body.deadline||null,stamp,stamp);return ok(res,goalView(db.prepare("SELECT * FROM goals WHERE id=?").get(id)),201);});
  router.patch("/goals/:id", auth, (req,res) => {const g=db.prepare("SELECT * FROM goals WHERE id=?").get(req.params.id);if(!g)return notFound(res,"Goal");if(g.owner_id!==req.user.id&&!(req.user.role==="PARENT"&&g.student_id&&db.prepare("SELECT 1 FROM parent_student_links WHERE parent_id=? AND student_id=? AND status='approved'").get(req.user.id,g.student_id)))return forbidden(res);const fields={title:["title",160],description:["description",2000],targetPathId:["target_path_id",100],deadline:["deadline",40]};for(const [key,[col,max]]of Object.entries(fields))if(req.body[key]!==undefined)db.prepare(`UPDATE goals SET ${col}=?,updated_at=? WHERE id=?`).run(clean(req.body[key],max)||null,now(),g.id);if(req.body.targetCount!==undefined){const n=req.body.targetCount===null?null:Number(req.body.targetCount);if(n!==null&&(!Number.isInteger(n)||n<1))return bad(res,"targetCount must be a positive integer.");db.prepare("UPDATE goals SET target_count=?,updated_at=? WHERE id=?").run(n,now(),g.id);}if(req.body.progress!==undefined){const p=Number(req.body.progress);if(!Number.isFinite(p)||p<0||p>100)return bad(res,"progress must be from 0 to 100.");const status=p>=100?"completed":p>0?"in-progress":"not-started";db.prepare("UPDATE goals SET progress=?,status=?,completed_at=?,updated_at=? WHERE id=?").run(p,status,p>=100?(g.completed_at||now()):null,now(),g.id);}return ok(res,goalView(db.prepare("SELECT * FROM goals WHERE id=?").get(g.id)));});
  router.delete("/goals/:id", auth, (req,res) => {const g=db.prepare("SELECT * FROM goals WHERE id=?").get(req.params.id);if(!g)return notFound(res,"Goal");if(g.owner_id!==req.user.id)return forbidden(res);db.prepare("DELETE FROM goals WHERE id=?").run(g.id);return res.status(204).end();});
  router.get("/analytics/teacher/classes", ...teacher, (req,res) => {const classes=req.user.role==="ADMIN"?db.prepare("SELECT * FROM classrooms").all():db.prepare("SELECT * FROM classrooms WHERE teacher_id=?").all(req.user.id);const data=classes.map((c)=>{const roster=db.prepare("SELECT COUNT(*) n FROM classroom_enrollments WHERE classroom_id=? AND status='active'").get(c.id).n;const assignments=db.prepare("SELECT id FROM assignments WHERE classroom_id=? AND status='published'").all(c.id);const submitted=db.prepare("SELECT COUNT(*) n FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.classroom_id=? AND a.status='published'").get(c.id).n;const graded=db.prepare("SELECT AVG(s.score*100.0/NULLIF(s.total_points,0)) average FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.classroom_id=? AND s.status='graded'").get(c.id).average;return {classroomId:c.id,name:c.name,studentCount:roster,assignmentCount:assignments.length,expectedSubmissions:roster*assignments.length,submittedCount:submitted,completionRate:roster*assignments.length?Math.round(submitted*100/(roster*assignments.length)):0,averageScore:graded==null?null:Number(graded.toFixed(1))};});return ok(res,data);});
  router.get("/analytics/teacher/students", ...teacher, (req,res) => {const sql=req.user.role==="ADMIN"?"SELECT u.id,u.full_name,u.email,COUNT(DISTINCT e.classroom_id) class_count,COUNT(DISTINCT s.id) submission_count,AVG(s.score*100.0/NULLIF(s.total_points,0)) average_score FROM users u LEFT JOIN classroom_enrollments e ON e.student_id=u.id AND e.status='active' LEFT JOIN classrooms c ON c.id=e.classroom_id LEFT JOIN assignments a ON a.classroom_id=c.id LEFT JOIN submissions s ON s.assignment_id=a.id AND s.student_id=u.id WHERE u.role='STUDENT' GROUP BY u.id ORDER BY u.full_name":"SELECT u.id,u.full_name,u.email,COUNT(DISTINCT e.classroom_id) class_count,COUNT(DISTINCT s.id) submission_count,AVG(s.score*100.0/NULLIF(s.total_points,0)) average_score FROM users u JOIN classroom_enrollments e ON e.student_id=u.id AND e.status='active' JOIN classrooms c ON c.id=e.classroom_id LEFT JOIN assignments a ON a.classroom_id=c.id LEFT JOIN submissions s ON s.assignment_id=a.id AND s.student_id=u.id WHERE u.role='STUDENT' AND c.teacher_id=? GROUP BY u.id ORDER BY u.full_name";const rows=req.user.role==="ADMIN"?db.prepare(sql).all():db.prepare(sql).all(req.user.id);return ok(res,rows.map((r)=>({...r,averageScore:r.average_score==null?null:Number(r.average_score.toFixed(1))})));});
  router.get("/analytics/teacher/weak-areas", ...teacher, (req,res) => {const assignments=req.user.role==="ADMIN"?db.prepare("SELECT a.id FROM assignments a WHERE a.status='published'").all():db.prepare("SELECT a.id FROM assignments a JOIN classrooms c ON c.id=a.classroom_id WHERE c.teacher_id=? AND a.status='published'").all(req.user.id);const areas=new Map();for(const assignment of assignments){const questions=db.prepare("SELECT snapshot_json FROM assignment_questions WHERE assignment_id=?").all(assignment.id).map((r)=>json(r.snapshot_json,{})).filter((q)=>q.type!=="Short Answer");const submissions=db.prepare("SELECT answers_json FROM submissions WHERE assignment_id=?").all(assignment.id).map((r)=>json(r.answers_json,{}));for(const question of questions){const key=`${question.subject||"General"}::${question.topic||"General"}`;const item=areas.get(key)||{subject:question.subject||"General",topic:question.topic||"General",attempts:0,correct:0};for(const answers of submissions){if(answers[question.questionId]===undefined)continue;item.attempts+=1;if(String(answers[question.questionId]).trim().toLowerCase()===String(question.correctAnswer).trim().toLowerCase())item.correct+=1;}areas.set(key,item);}}return ok(res,[...areas.values()].map((x)=>({...x,accuracyRate:x.attempts?Math.round(x.correct*100/x.attempts):null})).sort((a,b)=>(a.accuracyRate??101)-(b.accuracyRate??101)));});
  router.post("/parent/children", ...[auth,requireRoles("PARENT")], (req,res) => {const code=clean(req.body.studentCode,20).toUpperCase();const child=db.prepare("SELECT id FROM users WHERE student_code=? AND role='STUDENT' AND is_active=1").get(code);if(!child)return notFound(res,"Student");if(child.id===req.user.id)return bad(res,"A parent cannot link to their own account.");const prior=db.prepare("SELECT status FROM parent_student_links WHERE parent_id=? AND student_id=?").get(req.user.id,child.id);if(prior&&prior.status!=="disconnected")return res.status(409).json({error:{code:"LINK_EXISTS",message:`Parent link is already ${prior.status}.`}});const stamp=now();try{db.prepare("INSERT INTO parent_student_links(parent_id,student_id,status,requested_at,updated_at) VALUES(?,?,'pending',?,?) ON CONFLICT(parent_id,student_id) DO UPDATE SET status='pending',requested_at=excluded.requested_at,updated_at=excluded.updated_at").run(req.user.id,child.id,stamp,stamp);}catch{return bad(res,"Unable to create parent link.","LINK_CONFLICT");}return ok(res,{studentId:child.id,status:"pending",requestedAt:stamp},201);});
  router.get("/parent/children", ...[auth,requireRoles("PARENT")], (req,res) => ok(res,db.prepare("SELECT u.id,u.full_name,u.email,u.student_code,l.status,l.requested_at,l.updated_at FROM parent_student_links l JOIN users u ON u.id=l.student_id WHERE l.parent_id=? AND l.status='approved' ORDER BY u.full_name").all(req.user.id)));
  router.get("/parent/children/:studentId/overview", ...[auth,requireRoles("PARENT")], (req,res) => {const studentId=req.params.studentId;if(!db.prepare("SELECT 1 FROM parent_student_links WHERE parent_id=? AND student_id=? AND status='approved'").get(req.user.id,studentId))return forbidden(res);const student=db.prepare("SELECT id,full_name,email,student_code FROM users WHERE id=? AND role='STUDENT'").get(studentId);if(!student)return notFound(res,"Student");const classes=db.prepare("SELECT c.id,c.name,c.subject,c.grade_level FROM classrooms c JOIN classroom_enrollments e ON e.classroom_id=c.id WHERE e.student_id=? AND e.status='active'").all(studentId);const submissions=db.prepare("SELECT s.id,s.assignment_id,a.title assignment_title,s.status,s.score,s.total_points,s.feedback,s.submitted_at,s.graded_at FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE s.student_id=? ORDER BY s.updated_at DESC").all(studentId);const progress=db.prepare("SELECT lp.lesson_id,l.title lesson_title,lp.status,lp.score,lp.completed_at,lp.updated_at FROM lesson_progress lp JOIN learning_lessons l ON l.id=lp.lesson_id WHERE lp.user_id=? ORDER BY lp.updated_at DESC").all(studentId);const goals=db.prepare("SELECT * FROM goals WHERE owner_id=? OR student_id=? ORDER BY created_at DESC").all(studentId,studentId).map(goalView);return ok(res,{student,classrooms:classes,submissions,lessonProgress:progress,goals});});

  return router;
}

function validateQuestion(body) {
  const type=clean(body.type,40),question=clean(body.question,4000),topic=clean(body.topic,120),subject=clean(body.subject,120),difficulty=clean(body.difficulty,20);
  const choices=type==="True / False"?["True","False"]:parseList(body.choices).map((x)=>clean(String(x),300)).filter(Boolean);
  const answer=clean(body.correctAnswer,1000);
  if(!["Multiple Choice","True / False","Short Answer"].includes(type)||!question||!topic||!subject||!["Easy","Medium","Hard"].includes(difficulty))return {error:"Question fields are invalid."};
  if(type==="Multiple Choice"&&(choices.length<2||!choices.includes(answer)||new Set(choices.map((x)=>x.toLowerCase())).size!==choices.length))return {error:"Multiple choice options or answer are invalid."};
  if(type==="True / False"&&!['True','False'].includes(answer))return {error:"True / False answer must be True or False."};
  if(type==="Short Answer"&&!answer)return {error:"Short answer key is required."};
  return {value:{type,question,choices,correctAnswer:answer,explanation:clean(body.explanation,2000),subject,level:clean(body.level,80),topic,difficulty,tags:[...new Set(parseList(body.tags).map((x)=>clean(String(x),80)).filter(Boolean))]}};
}
function assignmentView(db,id,user){const a=db.prepare("SELECT * FROM assignments WHERE id=?").get(id);const rows=db.prepare("SELECT position,snapshot_json,points FROM assignment_questions WHERE assignment_id=? ORDER BY position").all(id);const ownSubmission=user.role==="STUDENT"?db.prepare("SELECT id FROM submissions WHERE assignment_id=? AND student_id=?").get(id,user.id):null;const questions=rows.map((r)=>{const q=json(r.snapshot_json,{});return {...q,points:r.points,...(user.role==="STUDENT"?((({correctAnswer,explanation,...safe})=>safe)(q)): {})};});return {id:a.id,teacherId:a.teacher_id,classroomId:a.classroom_id,title:a.title,instructions:a.instructions,status:a.status,startAt:a.start_at,startDate:a.start_at,dueAt:a.due_at,dueDate:a.due_at,allowLateSubmissions:Boolean(a.allow_late),totalPoints:a.total_points,questions,targetStudentIds:user.role==="STUDENT"?undefined:db.prepare("SELECT student_id FROM assignment_recipients WHERE assignment_id=?").all(id).map((r)=>r.student_id),submissionId:ownSubmission?.id||null,createdAt:a.created_at,updatedAt:a.updated_at};}
function canViewAssignment(db,user,a){return user.role==="ADMIN"||a.teacher_id===user.id||(user.role==="STUDENT"&&a.status==="published"&&!!db.prepare("SELECT 1 FROM classroom_enrollments WHERE classroom_id=? AND student_id=? AND status='active'").get(a.classroom_id,user.id)&&(!db.prepare("SELECT 1 FROM assignment_recipients WHERE assignment_id=?").get(a.id)||!!db.prepare("SELECT 1 FROM assignment_recipients WHERE assignment_id=? AND student_id=?").get(a.id,user.id)));}
function submissionView(db,id,includeAnswers){const s=db.prepare("SELECT * FROM submissions WHERE id=?").get(id);return {id:s.id,assignmentId:s.assignment_id,studentId:s.student_id,answers:includeAnswers?json(s.answers_json,{}):undefined,status:s.status,score:s.score,totalPoints:s.total_points,feedback:s.feedback,submittedAt:s.submitted_at,gradedAt:s.graded_at,gradedBy:s.graded_by,createdAt:s.created_at,updatedAt:s.updated_at};}
function goalView(g){return {id:g.id,ownerId:g.owner_id,studentId:g.student_id,createdBy:g.created_by,title:g.title,description:g.description,type:g.type,targetPathId:g.target_path_id,targetCount:g.target_count,deadline:g.deadline,progress:g.progress,status:g.status,createdAt:g.created_at,updatedAt:g.updated_at,completedAt:g.completed_at};}
