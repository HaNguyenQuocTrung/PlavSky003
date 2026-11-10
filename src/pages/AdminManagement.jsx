import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
import { useDemo, getStoredAccounts } from "../context/DemoContext";
import { getCorrectAnswer, getManagementQuestions } from "../data/adminData";
import { AdminQuestionBankManager } from "./QuestionBankPage";

const roles = ["Student", "Teacher", "Parent", "Admin"];
const statuses = ["New", "In Review", "Resolved", "Closed"];
const categories = [
  "Bug Report",
  "Feature Request",
  "UI/UX Improvement",
  "Content Issue",
  "Other",
];
const profileFields = [
  ["studentId", "Student ID"],
  ["enrollmentYear", "Enrollment year"],
  ["learningFocus", "Learning focus"],
  ["organization", "Organization"],
  ["learnerEmail", "Learner email"],
  ["relationship", "Relationship"],
];

function PageHeader({ title, description }) {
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

function AdminPage({ children }) {
  const { state } = useDemo();
  if (!state.authenticated || state.profile.role !== "Admin")
    return <Navigate to="/dashboard" replace />;
  return children;
}

export function AdminAccounts() {
  const { state, setAdminAccountStatus } = useDemo();
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("All");
  const [status, setStatus] = useState("All");
  const [actionError, setActionError] = useState("");
  const accounts = getStoredAccounts(state);
  const filtered = accounts.filter((account) => {
    const text = [
      account.profile.name,
      account.email,
      account.profile.studentId,
      account.role,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return (
      (role === "All" || account.role === role) &&
      (status === "All" ||
        (status === "Suspended" ? account.status === "suspended" : account.status !== "suspended")) &&
      text.includes(query.trim().toLowerCase())
    );
  });
  const changeStatus = (account) => {
    const nextStatus = account.status === "suspended" ? "active" : "suspended";
    if (
      !window.confirm(
        `${nextStatus === "suspended" ? "Suspend" : "Reactivate"} ${account.profile.name || account.email}?`,
      )
    )
      return;
    const result = setAdminAccountStatus(account.email, nextStatus);
    setActionError(result.error || "");
  };
  return (
    <AdminPage>
      <PageHeader
        title="Accounts"
        description="Inspect account details and control access without deleting profiles or changing roles."
      />
      <div className="admin-filters">
        <label>
          Search accounts
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name, email, or Student ID"
          />
        </label>
        <label>
          Role
          <select value={role} onChange={(event) => setRole(event.target.value)}>
            <option>All</option>
            {roles.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>
          Account status
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option>All</option>
            <option>Active</option>
            <option>Suspended</option>
          </select>
        </label>
      </div>
      {actionError && <p className="form-error" role="alert">{actionError}</p>}
      {!filtered.length ? (
        <Card><Empty title="No accounts found">Try changing the search or filters.</Empty></Card>
      ) : (
        <div className="admin-record-list">
          {filtered.map((account) => (
            <Card className="admin-record" key={account.email}>
              <div className="admin-record-heading">
                <div>
                  <h2>{account.profile.name || "Unnamed account"}</h2>
                  <p>{account.email}</p>
                </div>
                <span className="badge">{account.role}</span>
              </div>
              <div className="admin-account-control">
                <span className={`feedback-status ${account.status === "suspended" ? "closed" : "resolved"}`}>
                  {account.status === "suspended" ? "Suspended" : "Active"}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={account.email === state.profile.email}
                  onClick={() => changeStatus(account)}
                >
                  {account.status === "suspended" ? "Reactivate account" : "Suspend account"}
                </Button>
              </div>
              <details>
                <summary>Inspect profile details</summary>
                <dl className="admin-detail-list">
                  <div><dt>Email</dt><dd>{account.email}</dd></div>
                  <div><dt>Role</dt><dd>{account.role}</dd></div>
                  <div><dt>Status</dt><dd>{account.status === "suspended" ? "Suspended" : "Active"}</dd></div>
                  <div><dt>Registered</dt><dd>{account.registeredAt ? new Date(account.registeredAt).toLocaleString() : "Unavailable in existing record"}</dd></div>
                  {profileFields.map(([key, label]) =>
                    account.profile[key] ? (
                      <div key={key}>
                        <dt>{label}</dt><dd>{account.profile[key]}</dd>
                      </div>
                    ) : null,
                  )}
                </dl>
                {account.role === "Student" && (
                  <div className="admin-account-inspection">
                    <h3>Learning records</h3>
                    <p>
                      XP: {Number.isFinite(account.xp) ? account.xp : "Unavailable"} ·
                      Completed lessons: {Object.values(account.progress || {}).reduce(
                        (count, lessons) => count + (Array.isArray(lessons) ? lessons.length : 0),
                        0,
                      )}
                    </p>
                    <h4>Progress by learning path</h4>
                    {Object.entries(account.progress || {}).length ? (
                      Object.entries(account.progress).map(([pathId, lessonIds]) => (
                        <p key={pathId}>
                          {pathId}: {Array.isArray(lessonIds) ? lessonIds.length : 0} completed lesson(s)
                        </p>
                      ))
                    ) : <p className="muted">No completed path lessons recorded.</p>}
                    <h4>Quiz results</h4>
                    {Object.keys(account.quizResults || {}).length ? (
                      Object.entries(account.quizResults).map(([quizId, result]) => (
                        <p key={quizId}>
                          {quizId}: {result.score}/{result.total}
                          {result.date ? ` · ${new Date(result.date).toLocaleString()}` : ""}
                        </p>
                      ))
                    ) : <p className="muted">No quiz results recorded.</p>}
                    <h4>Assignment submissions</h4>
                    {(Array.isArray(state.assignmentSubmissions) ? state.assignmentSubmissions : [])
                      .filter((submission) => submission.studentEmail === account.email)
                      .map((submission) => (
                        <p key={submission.id}>
                          {(state.assignments || []).find((item) => item.id === submission.assignmentId)?.title || submission.assignmentId}
                          {" · "}{submission.status}
                          {Number.isFinite(submission.score) ? ` · ${submission.score}/${submission.totalPoints}` : ""}
                        </p>
                      ))}
                    <h4>Recent activity</h4>
                    {(account.history || []).length ? account.history.slice(0, 10).map((activity, index) => (
                      <p key={`${activity.id || "activity"}:${index}`}>
                        {activity.label} · {activity.detail || "No details"} · {activity.date ? new Date(activity.date).toLocaleString() : "Date unavailable"}
                      </p>
                    )) : <p className="muted">No activity history is available.</p>}
                  </div>
                )}
                {account.role === "Teacher" && (
                  <div className="admin-account-inspection">
                    <h3>Owned classrooms</h3>
                    {(state.classrooms || []).filter((item) => item.teacherEmail === account.email).map((item) => (
                      <p key={item.id}>{item.name} · {item.status} · {(item.members || []).length} enrolled</p>
                    ))}
                    {!(state.classrooms || []).some((item) => item.teacherEmail === account.email) && <p className="muted">No classrooms recorded.</p>}
                  </div>
                )}
                {account.role === "Parent" && (
                  <div className="admin-account-inspection">
                    <h3>Parent connections</h3>
                    {(state.parentStudentConnections || []).filter((item) => item.parentEmail === account.email).map((item) => (
                      <p key={item.id}>{item.studentEmail} · {item.status}</p>
                    ))}
                    {!(state.parentStudentConnections || []).some((item) => item.parentEmail === account.email) && <p className="muted">No connection records.</p>}
                  </div>
                )}
                <p className="muted">
                  Credentials and authentication secrets are not displayed.
                </p>
              </details>
            </Card>
          ))}
        </div>
      )}
    </AdminPage>
  );
}

export function AdminQuestions() {
  const { state } = useDemo();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({
    subject: "All",
    language: "All",
    path: "All",
    type: "All",
  });
  const questions = getManagementQuestions(state, false);
  const options = (key) =>
    [...new Set(questions.map((question) => question[key]).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
  const filtered = questions.filter((question) => {
    const matchesText = [
      question.question,
      question.explanation,
      question.pathTitle,
      ...question.choices,
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase());
    return (
      matchesText &&
      (filters.subject === "All" || question.subject === filters.subject) &&
      (filters.language === "All" || question.language === filters.language) &&
      (filters.path === "All" || question.pathTitle === filters.path) &&
      (filters.type === "All" || question.type === filters.type)
    );
  });
  const filterControl = (key, label, values) => (
    <label key={key}>
      {label}
      <select
        value={filters[key]}
        onChange={(event) =>
          setFilters((current) => ({ ...current, [key]: event.target.value }))
        }
      >
        <option>All</option>
        {values.map((value) => <option key={value}>{value}</option>)}
      </select>
    </label>
  );
  return (
    <AdminPage>
      <PageHeader
        title="Questions"
        description="Built-in lesson and practice content, plus the shared Teacher Question Bank."
      />
      <div className="admin-filters admin-filters-wide">
        <label>
          Search questions
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Question, answer, or explanation"
          />
        </label>
        {filterControl("subject", "Subject", options("subject"))}
        {filterControl("language", "Programming language", options("language"))}
        {filterControl("path", "Learning path", options("pathTitle"))}
        {filterControl("type", "Question type", options("type"))}
      </div>
      <p className="muted">{filtered.length} of {questions.length} questions</p>
      {!filtered.length ? (
        <Card><Empty title="No questions found">Try changing the filters or search terms.</Empty></Card>
      ) : (
        <div className="admin-record-list">
          {filtered.map((question) => (
            <Card className="admin-record admin-question" key={question.id}>
              <div className="admin-record-heading">
                <span className="badge">{question.type}</span>
                <span>{question.subject} · {question.language}</span>
              </div>
              <h2>{question.question}</h2>
              {question.choices.length > 0 && (
                <ol className="admin-question-options" type="A">
                  {question.choices.map((choice, index) => (
                    <li key={`${question.id}:${index}`}>
                      {choice}
                      {(Number.isInteger(question.answer)
                        ? question.answer === index
                        : getCorrectAnswer(question) === choice) && (
                        <b className="admin-correct-answer"> · Correct</b>
                      )}
                    </li>
                  ))}
                </ol>
              )}
              <p><b>Correct answer:</b> {getCorrectAnswer(question)}</p>
              {question.explanation && <p><b>Explanation:</b> {question.explanation}</p>}
              {question.pathTitle && <small>Learning path: {question.pathTitle}</small>}
            </Card>
          ))}
        </div>
      )}
      <AdminQuestionBankManager />
    </AdminPage>
  );
}

export function AdminFeedback() {
  const { state, updateFeedback } = useDemo();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({
    category: "All",
    role: "All",
    status: "All",
  });
  const [notes, setNotes] = useState({});
  const [messages, setMessages] = useState({});
  const feedback = Array.isArray(state.feedback) ? state.feedback : [];
  const rolesWithAnonymous = [...roles, "Unauthenticated"];
  const filtered = useMemo(
    () =>
      feedback.filter((item) => {
        const searchText = `${item.subject} ${item.description}`.toLowerCase();
        return (
          searchText.includes(query.trim().toLowerCase()) &&
          (filters.category === "All" || item.category === filters.category) &&
          (filters.role === "All" ||
            (item.submitter?.role || "Unauthenticated") === filters.role) &&
          (filters.status === "All" || item.status === filters.status)
        );
      }),
    [feedback, filters, query],
  );
  const setFilter = (key, value) =>
    setFilters((current) => ({ ...current, [key]: value }));
  const save = (item, event) => {
    event.preventDefault();
    const result = updateFeedback(item.id, {
      status: event.currentTarget.elements.status.value,
      note: notes[item.id] || "",
    });
    setMessages((current) => ({
      ...current,
      [item.id]: result.error || "Feedback record updated.",
    }));
    if (!result.error)
      setNotes((current) => ({ ...current, [item.id]: "" }));
  };
  return (
    <AdminPage>
      <PageHeader
        title="Feedback management"
        description="Review submissions from signed-in and unauthenticated visitors."
      />
      <div className="admin-filters admin-feedback-filters">
        <label>
          Search feedback
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Subject or description"
          />
        </label>
        <label>
          Category
          <select value={filters.category} onChange={(event) => setFilter("category", event.target.value)}>
            <option>All</option>
            {categories.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>
          Submitter role
          <select value={filters.role} onChange={(event) => setFilter("role", event.target.value)}>
            <option>All</option>
            {rolesWithAnonymous.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>
          Status
          <select value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
            <option>All</option>
            {statuses.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
      </div>
      {!filtered.length ? (
        <Card><Empty title="No feedback submissions">New submissions will appear here.</Empty></Card>
      ) : (
        <div className="admin-record-list">
          {filtered.map((item) => (
            <Card className="admin-record admin-feedback-record" key={item.id}>
              <div className="admin-record-heading">
                <span className="badge">{item.category}</span>
                <span className={`feedback-status ${item.status?.toLowerCase().replaceAll(" ", "-")}`}>
                  {item.status || "New"}
                </span>
              </div>
              <h2>{item.subject}</h2>
              <p className="feedback-description">{item.description}</p>
              <div className="admin-feedback-meta">
                <span>{new Date(item.submittedAt).toLocaleString()}</span>
                <span>Route: <code>{item.route || "/"}</code></span>
                <span>
                  Submitter: {item.submitter?.name || "Anonymous"}
                  {item.submitter?.email ? ` · ${item.submitter.email}` : ""}
                  {item.submitter?.role ? ` · ${item.submitter.role}` : ""}
                </span>
              </div>
              <details className="admin-feedback-history">
                <summary>Status history and internal notes</summary>
                <h3>Status history</h3>
                {(item.statusHistory || []).map((entry, index) => (
                  <p key={`${item.id}:status:${index}`}>
                    {entry.status} · {new Date(entry.changedAt).toLocaleString()} · {entry.changedBy}
                  </p>
                ))}
                <h3>Internal Admin notes</h3>
                {(item.internalNotes || []).length === 0 ? (
                  <p className="muted">No internal notes.</p>
                ) : (
                  item.internalNotes.map((entry, index) => (
                    <p key={`${item.id}:note:${index}`}>
                      {entry.note} · {new Date(entry.createdAt).toLocaleString()} · {entry.createdBy}
                    </p>
                  ))
                )}
              </details>
              <form className="admin-feedback-edit" onSubmit={(event) => save(item, event)}>
                <label>
                  Status
                  <select name="status" defaultValue={item.status || "New"}>
                    {statuses.map((status) => <option key={status}>{status}</option>)}
                  </select>
                </label>
                <label>
                  Internal note
                  <textarea
                    value={notes[item.id] || ""}
                    onChange={(event) =>
                      setNotes((current) => ({ ...current, [item.id]: event.target.value }))
                    }
                    maxLength={2000}
                    rows={2}
                    placeholder="Visible to Admins only"
                  />
                </label>
                <Button type="submit" variant="secondary">Save update</Button>
                {messages[item.id] && <span role="status">{messages[item.id]}</span>}
              </form>
            </Card>
          ))}
        </div>
      )}
    </AdminPage>
  );
}

export function AdminOverview({ state }) {
  const accounts = getStoredAccounts(state);
  const questions = getManagementQuestions(state);
  const bankQuestions = Array.isArray(state.questionBank) ? state.questionBank : [];
  const classrooms = Array.isArray(state.classrooms) ? state.classrooms : [];
  const assignments = Array.isArray(state.assignments) ? state.assignments : [];
  const submissions = Array.isArray(state.assignmentSubmissions)
    ? state.assignmentSubmissions
    : [];
  const connections = Array.isArray(state.parentStudentConnections)
    ? state.parentStudentConnections
    : [];
  const feedback = Array.isArray(state.feedback) ? state.feedback : [];
  const activeAccounts = accounts.filter((account) => account.status !== "suspended");
  const suspendedAccounts = accounts.length - activeAccounts.length;
  const activeClassrooms = classrooms.filter((item) => item.status === "active");
  const archivedClassrooms = classrooms.length - activeClassrooms.length;
  const publishedAssignments = assignments.filter((item) => item.status === "published");
  const expectedSubmissions = publishedAssignments.reduce((total, assignment) => {
    const classroom = classrooms.find((item) => item.id === assignment.classId);
    return total + (classroom?.members?.length || 0);
  }, 0);
  const submittedCount = submissions.filter((submission) =>
    ["submitted", "graded"].includes(submission.status),
  ).length;
  const statusCounts = statuses.map((status) => ({
    status,
    count: feedback.filter((item) => (item.status || "New") === status).length,
  }));
  const connectionStatuses = ["approved", "pending", "rejected", "disconnected"];
  const activity = Array.isArray(state.adminActivity) ? state.adminActivity : [];
  return (
    <>
      <div className="admin-role-counts">
        {roles.map((role) => (
          <Card key={role}>
            <span>{role} accounts</span>
            <b>{accounts.filter((account) => account.role === role).length}</b>
          </Card>
        ))}
      </div>
      <div className="metric-grid admin-metrics">
        <Card><b>{accounts.length}</b><span>Total accounts</span></Card>
        <Card><b>{activeAccounts.length}</b><span>Active accounts</span></Card>
        <Card><b>{suspendedAccounts}</b><span>Suspended accounts</span></Card>
        <Card><b>{activeClassrooms.length}/{classrooms.length}</b><span>Active / total classrooms</span></Card>
        <Card><b>{archivedClassrooms}</b><span>Archived classrooms</span></Card>
        <Card><b>{assignments.length}</b><span>Total assignments</span></Card>
        <Card>
          <b>{expectedSubmissions ? `${Math.round((submittedCount / expectedSubmissions) * 100)}%` : "—"}</b>
          <span>Published assignment submissions</span>
          <small>{expectedSubmissions ? `${submittedCount} of ${expectedSubmissions} expected` : "No expected submissions"}</small>
        </Card>
        <Card><b>{bankQuestions.length}</b><span>Question Bank records</span></Card>
        <Card><b>{bankQuestions.filter((item) => item.archived).length}</b><span>Archived Bank questions</span></Card>
        <Card><b>{questions.length}</b><span>All available questions</span></Card>
        <Card><b>{feedback.length}</b><span>Feedback submissions</span></Card>
      </div>
      <div className="admin-relationship-summary">
        <Card>
          <h2>Parent–Student connections</h2>
          {connectionStatuses.map((status) => (
            <div className="admin-status-row" key={status}>
              <span>{status[0].toUpperCase() + status.slice(1)}</span>
              <b>{connections.filter((item) => item.status === status).length}</b>
            </div>
          ))}
        </Card>
        <Card>
          <h2>Assignments</h2>
          {["draft", "published", "archived"].map((status) => (
            <div className="admin-status-row" key={status}>
              <span>{status[0].toUpperCase() + status.slice(1)}</span>
              <b>{assignments.filter((item) => item.status === status).length}</b>
            </div>
          ))}
          <p className="muted">
            {submissions.length} submissions recorded · {submissions.filter((item) => item.status === "graded").length} graded
          </p>
        </Card>
      </div>
      <Card className="admin-status-summary">
        <div className="section-head compact"><h2>Feedback by status</h2></div>
        {statusCounts.map(({ status, count }) => (
          <div className="admin-status-row" key={status}>
            <span>{status}</span><b>{count}</b>
          </div>
        ))}
      </Card>
      <div className="admin-quick-links">
        <Button to="/admin/accounts" variant="secondary">Manage accounts</Button>
        <Button to="/admin/classrooms" variant="secondary">Manage classrooms</Button>
        <Button to="/admin/connections" variant="secondary">Manage connections</Button>
        <Button to="/admin/questions" variant="secondary">Browse questions</Button>
        <Button to="/admin/assignments" variant="secondary">Review assignments</Button>
        <Button to="/admin/feedback" variant="secondary">Review feedback</Button>
        <Button to="/admin/registration-codes" variant="secondary">Registration Codes</Button>
        <Button to="/admin/activity" variant="secondary">Activity history</Button>
      </div>
      <Card className="admin-recent-activity">
        <div className="section-head compact">
          <h2>Recent administrative activity</h2>
          <Button to="/admin/activity" variant="ghost">View history</Button>
        </div>
        {activity.length ? activity.slice(0, 5).map((item) => (
          <div className="admin-status-row" key={item.id}>
            <span>{item.summary}</span>
            <small>{new Date(item.timestamp).toLocaleString()} · {item.actorName}</small>
          </div>
        )) : <p className="muted">No administrative action history is recorded yet.</p>}
      </Card>
      <p className="muted admin-demo-note">
        Counts come from stored demo records. A dash means no denominator or data is available; no historical Admin events are generated before activity tracking was added. This browser-only portal is not secure production administration.
      </p>
    </>
  );
}
