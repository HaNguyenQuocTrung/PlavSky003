import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
import { useDemo } from "../context/DemoContext";

function AdminOnly({ children }) {
  const { state } = useDemo();
  if (!state.authenticated || state.profile.role !== "Admin")
    return <Navigate to="/dashboard" replace />;
  return children;
}

function Header({ title, description }) {
  return (
    <div className="page-title">
      <div>
        <span className="eyebrow">ADMIN MANAGEMENT</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
    </div>
  );
}

function FilterBar({ query, setQuery, status, setStatus, statuses, placeholder }) {
  return (
    <div className="admin-filters">
      <label>
        Search records
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={placeholder}
        />
      </label>
      <label>
        Status
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="All">All</option>
          {statuses.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function AdminClassrooms() {
  const { state, setAdminClassroomStatus } = useDemo();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [error, setError] = useState("");
  const accounts = Array.isArray(state.accounts) ? state.accounts : [];
  const classrooms = Array.isArray(state.classrooms) ? state.classrooms : [];
  const assignments = Array.isArray(state.assignments) ? state.assignments : [];
  const filtered = classrooms.filter((classroom) => {
    const teacher = accounts.find((account) => account.email === classroom.teacherEmail);
    const searchable = `${classroom.name} ${classroom.teacherEmail} ${teacher?.profile?.name || ""}`.toLowerCase();
    return searchable.includes(query.trim().toLowerCase()) &&
      (status === "All" || classroom.status === status.toLowerCase());
  });
  const changeStatus = (classroom) => {
    const archived = classroom.status !== "archived";
    if (!window.confirm(`${archived ? "Archive" : "Restore"} “${classroom.name}”? Existing memberships and assignments will be preserved.`))
      return;
    const result = setAdminClassroomStatus(classroom.id, archived ? "archived" : "active");
    setError(result.error || "");
  };
  return (
    <AdminOnly>
      <Header title="Classroom management" description="Inspect all classrooms and preserve their membership and assignment records when archiving or restoring." />
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} statuses={["active", "archived"]} placeholder="Classroom or Teacher" />
      {error && <p className="form-error" role="alert">{error}</p>}
      {!filtered.length ? <Card><Empty title="No classrooms found">Classrooms will appear here when Teachers create them.</Empty></Card> : (
        <div className="admin-record-list">
          {filtered.map((classroom) => {
            const teacher = accounts.find((account) => account.email === classroom.teacherEmail);
            const requests = Array.isArray(classroom.joinRequests) ? classroom.joinRequests : [];
            const classAssignments = assignments.filter((item) => item.classId === classroom.id);
            return (
              <Card className="admin-record" key={classroom.id}>
                <div className="admin-record-heading">
                  <div><h2>{classroom.name}</h2><p>{classroom.subject} · {classroom.gradeLevel}</p></div>
                  <span className="badge">{classroom.status}</span>
                </div>
                <p>Teacher: {teacher?.profile?.name || "Account unavailable"} · {classroom.teacherEmail}</p>
                <p>{(classroom.members || []).length} enrolled · {requests.filter((item) => item.status === "pending").length} pending requests · {classAssignments.length} assignments</p>
                <details>
                  <summary>Inspect classroom contents</summary>
                  <div className="admin-detail-list">
                    <div><dt>Description</dt><dd>{classroom.description || "Unavailable"}</dd></div>
                    <div><dt>Created</dt><dd>{classroom.createdAt ? new Date(classroom.createdAt).toLocaleString() : "Unavailable in existing record"}</dd></div>
                  </div>
                  <h3>Enrolled Students</h3>
                  {(classroom.members || []).length ? (classroom.members || []).map((email) => {
                    const student = accounts.find((account) => account.email === email);
                    return <p key={email}>{student?.profile?.name || "Student account unavailable"} · {email}</p>;
                  }) : <p className="muted">No enrolled Students.</p>}
                  <h3>Join requests</h3>
                  {requests.length ? requests.map((request) => <p key={request.id}>{request.studentEmail} · {request.status}{request.requestedAt ? ` · ${new Date(request.requestedAt).toLocaleString()}` : ""}</p>) : <p className="muted">No request records.</p>}
                  <h3>Assignments</h3>
                  {classAssignments.length ? classAssignments.map((item) => <p key={item.id}>{item.title} · {item.status} · due {item.dueDate ? new Date(item.dueDate).toLocaleDateString() : "Unavailable"}</p>) : <p className="muted">No assignments.</p>}
                </details>
                <div className="admin-system-actions">
                  <Button type="button" variant="secondary" onClick={() => changeStatus(classroom)}>
                    {classroom.status === "archived" ? "Restore classroom" : "Archive classroom"}
                  </Button>
                  {error && <span role="alert">{error}</span>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </AdminOnly>
  );
}

export function AdminConnections() {
  const { state, setAdminConnectionStatus } = useDemo();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [error, setError] = useState("");
  const accounts = Array.isArray(state.accounts) ? state.accounts : [];
  const connections = Array.isArray(state.parentStudentConnections) ? state.parentStudentConnections : [];
  const filtered = connections.filter((item) =>
    `${item.parentEmail} ${item.studentEmail} ${item.studentId || ""}`.toLowerCase().includes(query.trim().toLowerCase()) &&
    (status === "All" || item.status === status),
  );
  const updateStatus = (connection, nextStatus) => {
    if (nextStatus === connection.status) return;
    if (!window.confirm(`Change this relationship from ${connection.status} to ${nextStatus}? This administrative action will be recorded.`))
      return;
    const result = setAdminConnectionStatus(connection.id, nextStatus);
    setError(result.error || "");
  };
  return (
    <AdminOnly>
      <Header title="Parent–Student connections" description="Inspect relationship status and its recorded changes. Pending requests are never automatically approved." />
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} statuses={["approved", "pending", "rejected", "disconnected"]} placeholder="Parent or Student email / ID" />
      {error && <p className="form-error" role="alert">{error}</p>}
      {!filtered.length ? <Card><Empty title="No connection records">Relationship records will appear here.</Empty></Card> : (
        <div className="admin-record-list">
          {filtered.map((connection) => {
            const parent = accounts.find((account) => account.email === connection.parentEmail);
            const student = accounts.find((account) => account.email === connection.studentEmail);
            return (
              <Card className="admin-record" key={connection.id}>
                <div className="admin-record-heading">
                  <div><h2>{parent?.profile?.name || "Parent"} ↔ {student?.profile?.name || "Student"}</h2><p>{connection.parentEmail} · {connection.studentEmail}</p></div>
                  <span className="badge">{connection.status}</span>
                </div>
                <p>Student ID: {connection.studentId || student?.profile?.studentId || "Unavailable"} · Requested: {connection.requestedAt ? new Date(connection.requestedAt).toLocaleString() : "Date unavailable"}</p>
                <details>
                  <summary>Inspect relationship history</summary>
                  {(connection.statusHistory || []).length ? connection.statusHistory.map((entry, index) => (
                    <p key={`${connection.id}:${index}`}>
                      {entry.fromStatus} → {entry.status} · {new Date(entry.changedAt).toLocaleString()} · {entry.changedBy}
                    </p>
                  )) : <p className="muted">No administrative status changes are recorded. Earlier relationship history was not retained.</p>}
                </details>
                <label className="admin-inline-status">
                  Change relationship status
                  <select value={connection.status} onChange={(event) => updateStatus(connection, event.target.value)}>
                    {["pending", "approved", "rejected", "disconnected"].map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
              </Card>
            );
          })}
        </div>
      )}
    </AdminOnly>
  );
}

export function AdminAssignments() {
  const { state, setAdminAssignmentArchived } = useDemo();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [error, setError] = useState("");
  const assignments = Array.isArray(state.assignments) ? state.assignments : [];
  const submissions = Array.isArray(state.assignmentSubmissions) ? state.assignmentSubmissions : [];
  const accounts = Array.isArray(state.accounts) ? state.accounts : [];
  const classrooms = Array.isArray(state.classrooms) ? state.classrooms : [];
  const filtered = useMemo(() => assignments.filter((item) => {
    const teacher = accounts.find((account) => account.email === item.teacherEmail);
    const classroom = classrooms.find((record) => record.id === item.classId);
    const text = `${item.title} ${item.teacherEmail} ${teacher?.profile?.name || ""} ${classroom?.name || item.className || ""}`.toLowerCase();
    return text.includes(query.trim().toLowerCase()) && (status === "All" || item.status === status);
  }), [accounts, assignments, classrooms, query, status]);
  const changeArchived = (assignment) => {
    const archived = assignment.status !== "archived";
    if (!window.confirm(`${archived ? "Archive" : "Restore"} “${assignment.title}”? Existing submissions and grading records will be preserved.`))
      return;
    const result = setAdminAssignmentArchived(assignment.id, archived);
    setError(result.error || "");
  };
  return (
    <AdminOnly>
      <Header title="Assignment oversight" description="Inspect Teacher assignments and submission totals. Published question snapshots and grading records are not editable here." />
      <FilterBar query={query} setQuery={setQuery} status={status} setStatus={setStatus} statuses={["draft", "published", "archived"]} placeholder="Assignment, Teacher, or classroom" />
      {error && <p className="form-error" role="alert">{error}</p>}
      {!filtered.length ? <Card><Empty title="No assignments found">Assignments will appear here when created by Teachers.</Empty></Card> : (
        <div className="admin-record-list">
          {filtered.map((assignment) => {
            const related = submissions.filter((item) => item.assignmentId === assignment.id);
            const teacher = accounts.find((account) => account.email === assignment.teacherEmail);
            const classroom = classrooms.find((item) => item.id === assignment.classId);
            return (
              <Card className="admin-record" key={assignment.id}>
                <div className="admin-record-heading">
                  <div><h2>{assignment.title}</h2><p>{classroom?.name || assignment.className || "Class unavailable"} · {teacher?.profile?.name || assignment.teacherEmail}</p></div>
                  <span className="badge">{assignment.status}</span>
                </div>
                <p>Due: {assignment.dueDate ? new Date(assignment.dueDate).toLocaleString() : "Unavailable"} · {assignment.questions?.length || 0} questions · {assignment.totalPoints ?? "—"} points</p>
                <p>{related.length} submissions · {related.filter((item) => item.status === "submitted").length} awaiting grading · {related.filter((item) => item.status === "graded").length} graded</p>
                <details>
                  <summary>Inspect assignment and submissions</summary>
                  <p>{assignment.instructions || "No instructions recorded."}</p>
                  {(assignment.questions || []).map((question, index) => (
                    <p key={question.questionId || `${assignment.id}:${index}`}>
                      {index + 1}. {question.question} · {question.points} points · {question.type}
                    </p>
                  ))}
                  {related.map((submission) => (
                    <p key={submission.id}>
                      {submission.studentEmail} · {submission.status}
                      {Number.isFinite(submission.score) ? ` · ${submission.score}/${submission.totalPoints}` : " · score unavailable"}
                      {submission.submittedAt ? ` · ${new Date(submission.submittedAt).toLocaleString()}` : ""}
                    </p>
                  ))}
                </details>
                <Button type="button" variant="secondary" onClick={() => changeArchived(assignment)}>
                  {assignment.status === "archived" ? "Restore assignment" : "Archive assignment"}
                </Button>
              </Card>
            );
          })}
        </div>
      )}
    </AdminOnly>
  );
}

export function AdminActivity() {
  const { state } = useDemo();
  const entries = Array.isArray(state.adminActivity) ? state.adminActivity : [];
  return (
    <AdminOnly>
      <Header title="Administrative activity" description="Recorded Admin actions from the time activity tracking was introduced." />
      {!entries.length ? <Card><Empty title="No administrative activity recorded">Past actions are not backfilled.</Empty></Card> : (
        <div className="admin-record-list">
          {entries.map((entry) => (
            <Card className="admin-record" key={entry.id}>
              <div className="admin-record-heading">
                <h2>{entry.summary}</h2>
                <span className="badge">{entry.action}</span>
              </div>
              <p>{entry.recordType} · {entry.recordId}</p>
              <small>{new Date(entry.timestamp).toLocaleString()} · {entry.actorName} ({entry.actorEmail})</small>
            </Card>
          ))}
        </div>
      )}
    </AdminOnly>
  );
}
