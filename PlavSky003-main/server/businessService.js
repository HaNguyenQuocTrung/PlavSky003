import crypto from "node:crypto";

const stamp = () => new Date().toISOString();
const id = () => crypto.randomUUID();

function transact(db, operation) {
  db.exec("BEGIN IMMEDIATE");
  try { const value = operation(); db.exec("COMMIT"); return value; }
  catch (error) { db.exec("ROLLBACK"); throw error; }
}

export class BusinessService {
  constructor(db) { this.db = db; }

  redeemRegistrationCode(userId, codeValue) {
    const codeText = String(codeValue || "").trim().toUpperCase();
    if (!codeText) throw Object.assign(new Error("code is required."), { status: 400 });
    return transact(this.db, () => {
      const code = this.db.prepare("SELECT * FROM registration_codes WHERE code=?").get(codeText);
      if (!code || code.status !== "active" || (code.expires_at && Date.parse(code.expires_at) <= Date.now()) || code.use_count >= code.max_uses)
        throw Object.assign(new Error("Code is invalid, expired, revoked, or fully redeemed."), { status: 409 });
      if (this.db.prepare("SELECT 1 FROM registration_code_redemptions WHERE code_id=? AND user_id=?").get(code.id, userId))
        throw Object.assign(new Error("This code has already been redeemed by this account."), { status: 409 });
      const user = this.db.prepare("SELECT role FROM users WHERE id=? AND is_active=1").get(userId);
      if (!user) throw Object.assign(new Error("Active account not found."), { status: 404 });
      if (user.role !== "STUDENT" && user.role !== code.role)
        throw Object.assign(new Error("This code cannot change the current account role."), { status: 409 });
      const at = stamp();
      this.db.prepare("INSERT INTO registration_code_redemptions(id,code_id,user_id,redeemed_at) VALUES(?,?,?,?)").run(id(), code.id, userId, at);
      const update = this.db.prepare("UPDATE registration_codes SET use_count=use_count+1,status=CASE WHEN use_count+1>=max_uses THEN 'exhausted' ELSE status END,updated_at=? WHERE id=? AND status='active' AND use_count<max_uses").run(at, code.id);
      if (!update.changes) throw Object.assign(new Error("Registration code has no remaining uses."), { status: 409 });
      if (user.role !== code.role) this.db.prepare("UPDATE users SET role=?,updated_at=? WHERE id=?").run(code.role, at, userId);
      if (code.classroom_id && code.role === "STUDENT") this.db.prepare("INSERT INTO classroom_enrollments(classroom_id,student_id,status,enrolled_at,created_by) VALUES(?,?,'active',?,?) ON CONFLICT(classroom_id,student_id) DO UPDATE SET status='active',enrolled_at=excluded.enrolled_at").run(code.classroom_id, userId, at, userId);
      return { role: code.role, cohort: code.cohort, classroomId: code.classroom_id, redeemedAt: at };
    });
  }

  enrollStudents({ classroomId, studentIds, actorId }) {
    return transact(this.db, () => {
      const enrolled = [];
      for (const studentId of [...new Set(studentIds)]) {
        const student = this.db.prepare("SELECT id FROM users WHERE id=? AND role='STUDENT' AND is_active=1").get(studentId);
        if (!student) throw Object.assign(new Error(`Student ${studentId} was not found.`), { status: 404 });
        const at = stamp();
        this.db.prepare("INSERT INTO classroom_enrollments(classroom_id,student_id,status,enrolled_at,created_by) VALUES(?,?,'active',?,?) ON CONFLICT(classroom_id,student_id) DO UPDATE SET status='active',enrolled_at=excluded.enrolled_at,created_by=excluded.created_by").run(classroomId, studentId, at, actorId);
        enrolled.push({ classroomId, studentId, status: "active", enrolledAt: at });
      }
      return enrolled;
    });
  }
}
