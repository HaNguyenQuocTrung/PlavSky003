import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button, Card, ProgressBar, Empty } from "../components/UI";
import {
  paths,
  findPath,
  findLesson,
  PATH_DOMAINS,
  quizzes,
} from "../data/learningData";
import {
  getStoredAccounts,
  useDemo,
  pathPercent,
} from "../context/DemoContext";
import { TerminalLesson } from "./TerminalLesson";
import { StudentIdDisplay } from "../components/StudentIdDisplay";
import { AdminOverview } from "./AdminManagement";
import { MejinChat } from "../components/MejinChat";
import { canAccessMejin } from "../services/mejinPolicy";
import { useSettings } from "../context/SettingsContext";

function localDateInputValue(date = new Date()) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function isTypingTarget() {
  const el = document.activeElement;
  const tag = el?.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el?.isContentEditable
  );
}

function choiceIndexFromKey(e, choiceCount) {
  if (e.metaKey || e.ctrlKey || e.altKey) return -1;
  if (isTypingTarget()) return -1;
  let idx = -1;
  if (e.key >= "1" && e.key <= "4") idx = parseInt(e.key, 10) - 1;
  else if (e.key.length === 1 && /[a-dA-D]/.test(e.key))
    idx = e.key.toUpperCase().charCodeAt(0) - 65;
  return idx >= 0 && idx < choiceCount ? idx : -1;
}
export function Dashboard() {
  const { state } = useDemo();
  const { t } = useSettings();
  const role = state.profile.role || "Student";
  if (role === "Teacher") return <TeacherDashboard name={state.profile.name} />;
  if (role === "Parent") return <ParentDashboard name={state.profile.name} />;
  if (role === "Admin") return <AdminDashboard state={state} />;

  const active =
    paths.find((p) => pathPercent(state, p) < 100) || paths[0];
  const pct = pathPercent(state, active);
  const activeDoneCount = (state.progress[active.id] || []).length;
  const total = paths.reduce(
    (n, p) => n + (state.progress[p.id] || []).length,
    0,
  );
  return (
    <>
      <div className="page-title studio-page-heading">
        <div>
          <span className="eyebrow">{t("studentWorkspace")}</span>
          <h1>{t("keepMoving")}</h1>
          <p>{t("continueNode")}</p>
        </div>
        <div className="dashboard-heading-actions">
          <Button to="/learning-paths" variant="secondary">
            {t("browsePaths")}
          </Button>
          {state.profile.role === "Student" && (
            <StudentIdDisplay studentId={state.profile.studentId} compact />
          )}
        </div>
      </div>
      <div className="stat-strip" aria-label="Learning statistics">
        <div className="stat-strip__item"><span className="stat-strip__label">{t("totalXp")}</span><strong className="stat-strip__value">{state.xp.toLocaleString()}</strong></div>
        <div className="stat-strip__item"><span className="stat-strip__label">{t("lessonsComplete")}</span><strong className="stat-strip__value">{total}</strong></div>
        <div className="stat-strip__item"><span className="stat-strip__label">{t("quizzesPassed")}</span><strong className="stat-strip__value">{Object.keys(state.quizResults).length}</strong></div>
        <div className="stat-strip__item"><span className="stat-strip__label">{t("currentPath")}</span><strong className="stat-strip__value">{pct}%</strong></div>
      </div>
      <section className="progression-section">
        <div className="section-head compact"><div><span className="eyebrow">{t("pickUp")}</span><h2>{active.title}</h2></div><Link to={`/learning-paths/${active.id}`}>{t("viewCurriculum")} →</Link></div>
        <div className="progression-track">
          {active.lessons.map((lesson, index) => {
            const completed = (state.progress[active.id] || []).includes(lesson.id);
            const current = !completed && active.lessons.find((item) => !(state.progress[active.id] || []).includes(item.id))?.id === lesson.id;
            return <Link key={lesson.id} to={`/learning-paths/${active.id}/lessons/${lesson.id}`} className={`progression-node ${completed ? "is-complete" : current ? "is-current" : "is-upcoming"}`} aria-current={current ? "step" : undefined}>
              <span className="progression-node__marker">{completed ? "✓" : String(index + 1).padStart(2, "0")}</span>
              <span className="progression-node__copy"><b>{lesson.title}</b><small>{lesson.time} · {completed ? t("completed") : current ? t("readyContinue") : t("upNext")}</small></span>
              {current && <span className="progression-node__action">{activeDoneCount ? t("continue") : t("start")} →</span>}
            </Link>;
          })}
        </div>
        <div className="progression-footer"><span>{active.lessons.filter((lesson) => (state.progress[active.id] || []).includes(lesson.id)).length} / {active.lessons.length} {t("nodesComplete")}</span><div className="studio-progress"><i style={{ width: `${pct}%` }} /></div><span className="studio-mono">{pct}%</span></div>
      </section>
      <section className="curriculum-overview">
        <div className="section-head compact"><div><span className="eyebrow">{t("yourCurriculum")}</span><h2>{t("learningPaths")}</h2></div><Link to="/learning-paths">{t("browseAll")} →</Link></div>
        {paths.map((path) => <details className="curriculum-accordion" key={path.id} open={path.id === active.id}>
          <summary><span><b>{path.title}</b><small>{path.domain} · {path.duration}</small></span><span className="curriculum-accordion__progress">{(state.progress[path.id] || []).length}/{path.lessons.length} · {pathPercent(state, path)}%</span></summary>
          <div className="curriculum-accordion__body">{path.lessons.map((lesson, index) => { const complete = (state.progress[path.id] || []).includes(lesson.id); return <Link key={lesson.id} to={`/learning-paths/${path.id}/lessons/${lesson.id}`}><span className={`node-dot ${complete ? "is-complete" : ""}`}>{complete ? "✓" : index + 1}</span><span>{lesson.title}</span><small>{complete ? "Done" : lesson.time}</small></Link>; })}</div>
        </details>)}
      </section>
      <section className="recent-ledger"><div className="section-head compact"><h2>{t("recentActivity")}</h2><Link to="/history">{t("openHistory")} →</Link></div>{state.history.length ? state.history.slice(0, 5).map((item) => <div className="studio-ledger-row" key={item.id}><span className="ledger-state">✓</span><div><b>{item.label}</b><small>{item.detail}</small></div><time>{new Date(item.date).toLocaleDateString()}</time></div>) : <Empty title={t("noActivity")}>{t("completeLesson")}</Empty>}</section>
      <StudentConnections />
    </>
  );
}

function RoleDashboardSection({ id, title, description, status, action }) {
  return (
    <Card className="role-dashboard-card" id={id}>
      <span className="eyebrow">{status}</span>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </Card>
  );
}

function TeacherDashboard({ name }) {
  const { t } = useSettings();
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">{t("teacherWorkspace")}</span>
          <h1>{t("welcome")}, {name.split(" ")[0]}.</h1>
          <p>{t("teacherIntro")}</p>
        </div>
        <Button to="/classrooms">{t("manageClassrooms")} →</Button>
      </div>
      <div className="role-dashboard-grid">
        <RoleDashboardSection
          id="classroom"
          title={t("classroomManagement")}
          description="Your classroom overview will appear here when classroom workflows are introduced."
          status="CLASSROOM"
        />
        <RoleDashboardSection
          id="students"
          title={t("students")}
          description="No student roster is connected in this frontend demo."
          status="LEARNERS"
        />
        <RoleDashboardSection
          id="assignments"
          title={t("assignments")}
          description="Assignment creation and tracking are planned for a later phase."
          status="TEACHING"
        />
        <RoleDashboardSection
          id="class-performance"
          title={t("classPerformance")}
          description="Class-wide performance insights will be shown when classroom data is available."
          status="OVERVIEW"
        />
      </div>
    </>
  );
}

function ParentDashboard({ name }) {
  const { t } = useSettings();
  const {
    state,
    requestParentConnection,
    removeParentConnection,
    getParentConnectedStudents,
    getParentStudentOverview,
    getParentGoalsForStudent,
    saveParentGoal,
    deleteParentGoal,
  } = useDemo();
  const [studentId, setStudentId] = useState("");
  const [error, setError] = useState("");
  const [selectedEmail, setSelectedEmail] = useState("");
  const [goalForm, setGoalForm] = useState(null);
  const [goalError, setGoalError] = useState("");
  const [goalNotice, setGoalNotice] = useState("");
  const connections = (Array.isArray(state.parentStudentConnections)
    ? state.parentStudentConnections
    : []
  ).filter(
    (connection) =>
      connection.parentEmail === state.profile.email.trim().toLowerCase(),
  );
  const connectedStudents = getParentConnectedStudents();
  const activeEmail = connectedStudents.some(
    (student) => student.email === selectedEmail,
  )
    ? selectedEmail
    : connectedStudents[0]?.email || "";
  const overview = activeEmail
    ? getParentStudentOverview(activeEmail)
    : null;
  const parentGoals = activeEmail
    ? getParentGoalsForStudent(activeEmail)
    : [];
  const totalLessons = paths.reduce(
    (total, path) => total + path.lessons.length,
    0,
  );
  const completedLessons = overview?.completedLessons || 0;
  const overallProgress = totalLessons
    ? Math.min(100, Math.round((completedLessons / totalLessons) * 100))
    : 0;
  const quizResults = Object.values(overview?.quizResults || {}).filter(
    (result) =>
      Number.isFinite(result.score) &&
      Number.isFinite(result.total) &&
      result.total > 0,
  );
  const quizScore = quizResults.reduce((sum, result) => sum + result.score, 0);
  const quizTotal = quizResults.reduce((sum, result) => sum + result.total, 0);
  const quizPercent = quizTotal
    ? Math.round((quizScore / quizTotal) * 100)
    : null;
  const history = overview?.history || [];
  const datedHistory = history
    .map((activity) => ({ ...activity, time: new Date(activity.date).getTime() }))
    .filter((activity) => Number.isFinite(activity.time));
  const recentTrend = datedHistory.filter(
    (activity) => activity.time >= Date.now() - 7 * 24 * 60 * 60 * 1000,
  ).length;
  const previousTrend = datedHistory.filter(
    (activity) =>
      activity.time >= Date.now() - 14 * 24 * 60 * 60 * 1000 &&
      activity.time < Date.now() - 7 * 24 * 60 * 60 * 1000,
  ).length;
  const assignmentStatus = (assignment) => {
    if (assignment.submissionStatus === "graded") return "Graded";
    if (assignment.submissionStatus === "submitted") return "Submitted";
    if (assignment.submissionStatus === "in_progress") return "In Progress";
    if (Date.now() > new Date(assignment.dueDate).getTime()) return "Overdue";
    return "Not Started";
  };
  const submitRequest = (event) => {
    event.preventDefault();
    const result = requestParentConnection(studentId);
    if (result.error) {
      setError(result.error);
      return;
    }
    setError("");
    setStudentId("");
  };

  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">{t("parentWorkspace")}</span>
          <h1>{t("welcome")}, {name.split(" ")[0]}.</h1>
          <p>{t("parentIntro")}</p>
        </div>
      </div>
      <section id="children" className="parent-dashboard-section">
        <div className="section-head compact">
          <h2>{t("connectedStudents")}</h2>
        </div>
        <Card className="parent-connect-card">
          <h3>{t("connectStudent")}</h3>
          <p>{t("connectStudentHelp")}</p>
          <form onSubmit={submitRequest}>
            <label htmlFor="student-connection-id">{t("studentId")}</label>
            <div className="connection-form-row">
              <input
                id="student-connection-id"
                autoComplete="off"
                placeholder="PPSEYYNNNN"
                value={studentId}
                onChange={(event) => setStudentId(event.target.value)}
              />
              <Button type="submit" disabled={!studentId.trim()}>
                {t("sendRequest")}
              </Button>
            </div>
          </form>
          {error && <p className="form-error" role="alert">{error}</p>}
        </Card>
        {connectedStudents.length > 0 ? (
          <div className="parent-student-picker">
            <label htmlFor="parent-student-select">{t("viewingStudent")}</label>
            <select
              id="parent-student-select"
              value={activeEmail}
              onChange={(event) => {
                setSelectedEmail(event.target.value);
                setGoalForm(null);
                setGoalError("");
                setGoalNotice("");
              }}
            >
              {connectedStudents.map((student) => (
                <option key={student.email} value={student.email}>
                  {student.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <Card className="parent-empty-card">
            <Empty title={t("parentNoConnections")}>
              {t("parentNoConnectionsHelp")}
            </Empty>
          </Card>
        )}
        {connections.length > 0 && (
          <div className="connection-list parent-request-list">
            {            connections.map((connection) => {
              const firstName =
                connection.studentFirstName || "Student";
              const approved =
                connection.status === "approved" &&
                connectedStudents.some(
                  (entry) => entry.email === connection.studentEmail,
                );
              return (
                <Card className="connection-record" key={connection.id}>
                  <div className="connection-record-heading">
                    <div>
                      <h3>
                        {approved
                          ? connectedStudents.find(
                              (student) =>
                                student.email === connection.studentEmail,
                            )?.name || firstName
                          : firstName}
                      </h3>
                      <span className={`connection-status ${connection.status}`}>
                        {connection.status}
                      </span>
                    </div>
                    <code>
                      {approved
                        ? `${String(connectedStudents.find(
                            (student) =>
                              student.email === connection.studentEmail,
                          )?.studentId || "").slice(0, 6)}****`
                        : `${String(connection.studentId).slice(0, 6)}****`}
                    </code>
                  </div>
                  {connection.status === "pending" && (
                    <p className="muted">
                      Waiting for {firstName} to approve. Private learning details
                      are not available yet.
                    </p>
                  )}
                  {connection.status === "rejected" && (
                    <p className="muted">This request was rejected.</p>
                  )}
                  <Button
                    variant="ghost"
                    onClick={() => removeParentConnection(connection.id)}
                  >
                    {approved ? "Remove connection" : "Remove request"}
                  </Button>
                </Card>
              );
            })}
          </div>
        )}
      </section>
      {overview && (
        <>
          <section className="parent-dashboard-section" id="learning-progress">
            <div className="section-head compact">
              <div>
                <h2>{t("learningProgress")}</h2>
                <p>{overview.student.name} · Student ID {overview.student.studentId ? `${overview.student.studentId.slice(0, 6)}****` : "Unavailable"}</p>
              </div>
            </div>
            <div className="metric-grid parent-metric-grid">
              <Card><b>{overallProgress}%</b><span>Overall lesson progress</span></Card>
              <Card><b>{overview.xp}</b><span>XP earned</span></Card>
              <Card><b>{completedLessons}</b><span>Lessons completed</span></Card>
              <Card>
                <b>{quizPercent === null ? "—" : `${quizPercent}%`}</b>
                <span>
                  Quiz score
                  {quizTotal ? ` · ${quizScore}/${quizTotal} across ${quizResults.length}` : " · No quiz results"}
                </span>
              </Card>
            </div>
            <p className="muted parent-data-note">
              Overview values are derived from the connected Student’s saved
              browser data. Missing quiz results or activity are shown as
              unavailable, not estimated.
            </p>
            <Card className="parent-progress-card">
              <h3>{t("learningPaths")}</h3>
              {paths.map((path) => {
                const done = (overview.progress[path.id] || []).length;
                const percent = path.lessons.length
                  ? Math.min(100, Math.round((done / path.lessons.length) * 100))
                  : 0;
                return (
                  <div className="parent-path-progress" key={path.id}>
                    <div>
                      <b>{path.title}</b>
                      <span>
                        {done} of {path.lessons.length} lessons
                        {done ? ` · ${percent}%` : " · Not started"}
                      </span>
                    </div>
                    <ProgressBar value={percent} />
                  </div>
                );
              })}
            </Card>
            <div className="role-dashboard-grid parent-detail-grid">
              <Card id="parent-quiz-results">
                <h3>{t("quizResults")}</h3>
                {quizResults.length === 0 ? (
                  <p className="muted">No quiz results are recorded yet.</p>
                ) : (
                  Object.entries(overview.quizResults)
                    .filter(([, result]) => Number.isFinite(result.score))
                    .map(([quizId, result]) => {
                      const quiz = quizzes.find((item) => item.id === quizId);
                      return (
                        <div className="parent-result-row" key={quizId}>
                          <b>{quiz?.title || quizId}</b>
                          <span>{result.score}/{result.total}</span>
                          {result.date && <small>{new Date(result.date).toLocaleDateString()}</small>}
                        </div>
                      );
                    })
                )}
              </Card>
              <Card>
                <h3>{t("practiceActivity")}</h3>
                {history.filter((activity) =>
                  activity.label?.toLowerCase().includes("practice"),
                ).length === 0 ? (
                  <p className="muted">No practice sessions are recorded in the available history.</p>
                ) : (
                  history
                    .filter((activity) => activity.label?.toLowerCase().includes("practice"))
                    .slice(0, 5)
                    .map((activity) => (
                      <div className="parent-result-row" key={activity.id}>
                        <b>{activity.label}</b>
                        <span>{activity.detail || "Practice activity"}</span>
                        <small>{new Date(activity.date).toLocaleString()}</small>
                      </div>
                    ))
                )}
              </Card>
            </div>
            <Card className="parent-activity-card">
              <h3>{t("recentLearningActivities")}</h3>
              {datedHistory.length === 0 ? (
                <p className="muted">No dated learning activities are available.</p>
              ) : (
                <>
                  {datedHistory.slice(0, 6).map((activity) => (
                    <div className="parent-result-row" key={`${activity.id}:${activity.date}`}>
                      <b>{activity.label}</b>
                      <span>{activity.detail}</span>
                      <small>{new Date(activity.date).toLocaleString()}</small>
                    </div>
                  ))}
                  {datedHistory.length >= 2 ? (
                    <p className="parent-trend-note">
                      Recorded activity: {recentTrend} in the last 7 days and{" "}
                      {previousTrend} in the prior 7 days.
                    </p>
                  ) : (
                    <p className="parent-trend-note">
                      Trend unavailable until more dated activity is recorded.
                    </p>
                  )}
                  <p className="parent-history-note">
                    Activity reflects the history currently retained in the demo profile.
                  </p>
                </>
              )}
            </Card>
          </section>
          <section className="parent-dashboard-section" id="parent-assignments">
            <div className="section-head compact">
              <div>
                <h2>{t("assignments")}</h2>
                <p>Read-only status and grading information for {overview.student.name}.</p>
              </div>
            </div>
            {overview.assignments.length === 0 ? (
              <Card><Empty title="No class assignments available">Assignments from approved classes will appear here.</Empty></Card>
            ) : (
              <div className="parent-assignment-list">
                {overview.assignments.map((assignment) => (
                  <Card className="parent-assignment-card" key={assignment.id}>
                    <div className="parent-assignment-heading">
                      <div>
                        <span className={`feedback-status ${assignmentStatus(assignment).toLowerCase().replaceAll(" ", "-")}`}>
                          {assignmentStatus(assignment)}
                        </span>
                        <h3>{assignment.title}</h3>
                        <p>{assignment.className}</p>
                      </div>
                      <span>Due {new Date(assignment.dueDate).toLocaleString()}</span>
                    </div>
                    <div className="connected-learning-summary">
                      {assignment.score !== null && (
                        <span>Score {assignment.score}/{assignment.totalPoints}</span>
                      )}
                      {assignment.submissionStatus === "submitted" && (
                        <span>Awaiting Teacher grading</span>
                      )}
                      {assignment.submissionStatus === "in_progress" && (
                        <span>Work in progress</span>
                      )}
                    </div>
                    {assignment.feedback && (
                      <p className="parent-assignment-feedback">
                        <b>Teacher feedback:</b> {assignment.feedback}
                      </p>
                    )}
                    {Object.values(assignment.manualGrades).some(
                      (grade) => grade.feedback,
                    ) && (
                      <details>
                        <summary>Question feedback</summary>
                        {Object.entries(assignment.manualGrades).map(
                          ([questionId, grade]) =>
                            grade.feedback ? (
                              <p key={questionId}>{grade.feedback}</p>
                            ) : null,
                        )}
                      </details>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </section>
          <section className="parent-dashboard-section" id="parent-goals">
            <div className="section-head compact parent-goals-heading">
              <div>
                <h2>{t("learningGoals")}</h2>
                <p>Parent-created goals for {overview.student.name}.</p>
              </div>
              <Button
                onClick={() => {
                  setGoalError("");
                  setGoalNotice("");
                  setGoalForm({
                    title: "",
                    description: "",
                    target: "",
                    deadline: "",
                    progress: 0,
                  });
                }}
              >
                Add goal
              </Button>
            </div>
            {goalError && <p className="form-error" role="alert">{goalError}</p>}
            {goalNotice && <p className="form-success" role="status">{goalNotice}</p>}
            {goalForm && (
              <Card className="parent-goal-form-card">
                <h3>{goalForm.id ? "Edit learning goal" : "Create learning goal"}</h3>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (goalForm.deadline && goalForm.deadline < localDateInputValue()) {
                      setGoalError(t("goalDeadlinePast"));
                      setGoalNotice("");
                      return;
                    }
                    const result = saveParentGoal(activeEmail, goalForm);
                    if (result.error) {
                      setGoalError(result.error);
                      setGoalNotice("");
                    } else {
                      setGoalError("");
                      setGoalNotice("Learning goal saved.");
                      setGoalForm(null);
                    }
                  }}
                noValidate
                >
                  <label>
                    Title
                    <input
                      value={goalForm.title}
                      onChange={(event) => setGoalForm((current) => ({ ...current, title: event.target.value }))}
                      maxLength={160}
                      required
                    />
                  </label>
                  <label>
                    Description
                    <textarea
                      value={goalForm.description}
                      onChange={(event) => setGoalForm((current) => ({ ...current, description: event.target.value }))}
                      maxLength={1500}
                      rows={2}
                    />
                  </label>
                  <div className="parent-goal-form-grid">
                    <label>
                      Target
                      <input
                        value={goalForm.target}
                        onChange={(event) => setGoalForm((current) => ({ ...current, target: event.target.value }))}
                        maxLength={200}
                        placeholder="e.g. Complete 3 lessons"
                        required
                      />
                    </label>
                    <label>
                      Deadline
                      <input
                        type="date"
                        min={localDateInputValue()}
                        value={goalForm.deadline}
                        onChange={(event) => setGoalForm((current) => ({ ...current, deadline: event.target.value }))}
                      />
                    </label>
                    <label>
                      Progress ({goalForm.progress}%)
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="5"
                        value={goalForm.progress}
                        onChange={(event) => setGoalForm((current) => ({ ...current, progress: Number(event.target.value) }))}
                      />
                    </label>
                  </div>
                  <div className="assignment-form-actions">
                    <Button type="submit">Save goal</Button>
                    <Button type="button" variant="secondary" onClick={() => setGoalForm(null)}>Cancel</Button>
                  </div>
                </form>
              </Card>
            )}
            {parentGoals.length === 0 && !goalForm ? (
              <Card><Empty title="No learning goals yet">Create a goal to help support this Student’s next steps.</Empty></Card>
            ) : (
              <div className="parent-goal-list">
                {parentGoals.map((goal) => (
                  <Card className="parent-goal-card" key={goal.id}>
                    <div className="parent-assignment-heading">
                      <div>
                        <h3>{goal.title}</h3>
                        <span className={`feedback-status ${goal.status === "completed" ? "resolved" : goal.status === "overdue" ? "closed" : ""}`}>
                          {goal.status.replace("-", " ")}
                        </span>
                      </div>
                      {goal.deadline && <span>Due {new Date(`${goal.deadline}T00:00:00`).toLocaleDateString()}</span>}
                    </div>
                    {goal.description && <p>{goal.description}</p>}
                    <p><b>Target:</b> {goal.target}</p>
                    <ProgressBar value={goal.progress} label="Progress" />
                    <div className="parent-goal-actions">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setGoalError("");
                          setGoalNotice("");
                          setGoalForm({ ...goal });
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          if (!window.confirm(`Delete "${goal.title}"?`)) return;
                          const result = deleteParentGoal(activeEmail, goal.id);
                          setGoalError(result.error || "");
                          setGoalNotice(result.success ? "Learning goal deleted." : "");
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}

function StudentConnections() {
  const {
    state,
    respondToParentConnection,
    removeParentConnection,
  } = useDemo();
  const [error, setError] = useState("");
  const email = state.profile.email.trim().toLowerCase();
  const connections = (Array.isArray(state.parentStudentConnections)
    ? state.parentStudentConnections
    : []
  ).filter(
    (connection) => connection.studentEmail === email,
  );
  const accounts = getStoredAccounts(state);
  const respond = (id, status) => {
    const result = respondToParentConnection(id, status);
    setError(result.error || "");
  };

  return (
    <>
      <section className="connection-list">
        <div className="section-head compact">
          <h2>Parent connections</h2>
        </div>
        <p className="muted">
          Approve a Parent before sharing your learning overview. Your Student
          ID is required to send a request.
        </p>
        {error && <p className="form-error">{error}</p>}
        {connections.length === 0 ? (
          <Card>
            <Empty title="No Parent connection requests">
              Requests will appear here when a Parent enters your Student ID.
              Your learning data remains private unless you approve.
            </Empty>
          </Card>
        ) : (
          connections.map((connection) => {
            const parent = accounts.find(
              (account) => account.email === connection.parentEmail,
            );
            const isPending = connection.status === "pending";
            return (
              <Card className="connection-record" key={connection.id}>
                <div className="connection-record-heading">
                  <div>
                    <h3>{parent?.profile.name || "Parent account"}</h3>
                    {parent?.profile.email && (
                      <p className="muted">{parent.profile.email}</p>
                    )}
                  </div>
                  <span className={`connection-status ${connection.status}`}>
                    {connection.status}
                  </span>
                </div>
                {isPending && (
                  <>
                    <p className="muted">
                      Approve to share your learning overview with this Parent.
                    </p>
                    <div className="connection-actions">
                      <Button onClick={() => respond(connection.id, "approved")}>
                        Approve
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => respond(connection.id, "rejected")}
                      >
                        Reject
                      </Button>
                    </div>
                  </>
                )}
                {connection.status === "approved" && (
                  <>
                    <p className="muted">
                      This Parent can view your learning overview.
                    </p>
                    <Button
                      variant="ghost"
                      onClick={() => removeParentConnection(connection.id)}
                    >
                      Disconnect Parent
                    </Button>
                  </>
                )}
                {connection.status === "rejected" && (
                  <p className="muted">
                    You rejected this connection request.
                  </p>
                )}
              </Card>
            );
          })
        )}
      </section>
    </>
  );
}

function AdminDashboard({ state }) {
  const { t } = useSettings();
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">{t("adminManagement")}</span>
          <h1>{t("managementOverview")}</h1>
          <p>{t("managementDescription")}</p>
        </div>
      </div>
      <AdminOverview state={state} />
    </>
  );
}

export function LearningPaths() {
  const [term, setTerm] = useState("");
  const [level, setLevel] = useState("All");
  const [domain, setDomain] = useState("All");
  const query = term.trim().toLowerCase();
  const result = paths.filter((p) => {
    const matchesLevel = level === "All" || p.level === level;
    const matchesDomain = domain === "All" || p.domain === domain;
    const matchesSearch =
      !query ||
      p.title.toLowerCase().includes(query) ||
      p.lessons.some((l) => l.title.toLowerCase().includes(query));
    return matchesLevel && matchesDomain && matchesSearch;
  });
  const grouped = PATH_DOMAINS.map((label) => ({
    label,
    items: result.filter((p) => p.domain === label),
  })).filter((group) => group.items.length);
  return (
    <>
      <div className="page-title studio-page-heading">
        <div>
          <span className="eyebrow">NODE PROGRESSION</span>
          <h1>Choose a learning path.</h1>
          <p>Open a curriculum section and move through its lessons in sequence.</p>
        </div>
      </div>
      <div className="filters">
        <input
          aria-label="Search learning paths"
          placeholder="Search paths or lessons"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        <select
          aria-label="Filter by level"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option>All</option>
          {[...new Set(paths.map((path) => path.level))].map((item) => <option key={item}>{item}</option>)}
        </select>
        <select
          aria-label="Filter by domain"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
        >
          <option>All</option>
          {PATH_DOMAINS.map((label) => (
            <option key={label}>{label}</option>
          ))}
        </select>
      </div>
      {grouped.length ? (
        grouped.map((group) => (
          <section key={group.label} className="path-domain studio-path-domain">
            <div className="section-head compact"><div><span className="eyebrow">CURRICULUM SECTION</span><h2>{group.label}</h2></div></div>
            {group.items.map((path) => <details className="curriculum-accordion" key={path.id}>
              <summary><span><b>{path.title}</b><small>{path.description}</small></span><span className="curriculum-accordion__progress">{path.lessons.length} lessons</span></summary>
              <div className="curriculum-accordion__body">{path.lessons.map((lesson, index) => <Link key={lesson.id} to={`/learning-paths/${path.id}/lessons/${lesson.id}`}><span className="node-dot">{index + 1}</span><span>{lesson.title}</span><small>{lesson.time}</small></Link>)}</div>
              <div className="curriculum-accordion__footer"><Link to={`/learning-paths/${path.id}`}>Open full progression →</Link></div>
            </details>)}
          </section>
        ))
      ) : (
        <Empty title="No paths found">
          Try another search term or clear the filters.
        </Empty>
      )}
    </>
  );
}
export function PathDetail() {
  const { id } = useParams();
  const path = findPath(id);
  const { state, resetPath } = useDemo();
  const [confirm, setConfirm] = useState(false);
  if (!path)
    return (
      <Empty title="Path not found">This learning path is not available.</Empty>
    );
  const done = state.progress[path.id] || [];
  const pct = pathPercent(state, path);
  const next = path.lessons.find((l) => !done.includes(l.id)) || path.lessons[0];
  return (
    <>
      <Link className="back-link" to="/learning-paths">
        ← All paths
      </Link>
      <section className="path-hero studio-path-hero">
        <div>
          <span className="eyebrow">LEARNING PATH · {path.domain}</span>
          <h1>{path.title}</h1>
          <p>{path.description}</p>
          <span>{path.lessons.length} lessons · {path.duration}</span>
        </div>
        <div className="path-hero-action">
          <strong className="studio-mono studio-path-percent">{pct}%</strong><span>PATH COMPLETE</span>
          <div className="studio-progress"><i style={{ width: `${pct}%` }} /></div>
          <Button to={`/learning-paths/${path.id}/lessons/${next.id}`}>{pct ? "Continue" : "Start"} →</Button>
        </div>
      </section>
      <div className="lesson-section-head studio-section-head">
        <div>
          <h2>Lessons</h2>
          <p>Move through the sequence at your own pace.</p>
        </div>
        {confirm ? (
          <div className="confirm">
            <span>Reset only this path?</span>
            <Button
              onClick={() => {
                resetPath(path.id);
                setConfirm(false);
              }}
            >
              Yes, reset
            </Button>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="ghost" onClick={() => setConfirm(true)}>
            Reset path progress
          </Button>
        )}
      </div>
      <div className="progression-track progression-track--detail">
        {path.lessons.map((lesson, index) => {
          const complete = done.includes(lesson.id);
          const current = !complete && lesson.id === next.id;
          return <Link key={lesson.id} to={`/learning-paths/${path.id}/lessons/${lesson.id}`} className={`progression-node ${complete ? "is-complete" : current ? "is-current" : "is-upcoming"}`} aria-current={current ? "step" : undefined}>
            <span className="progression-node__marker">{complete ? "✓" : String(index + 1).padStart(2, "0")}</span>
            <span className="progression-node__copy"><b>{lesson.title}</b><small>{lesson.time} · {complete ? "Completed" : current ? "Current lesson" : "Upcoming"}</small></span>
            <span className="progression-node__action">{complete ? "REVIEW" : current ? "START / CONTINUE" : "OPEN"} →</span>
          </Link>;
        })}
      </div>
    </>
  );
}
export function Lesson() {
  const { id, lessonId } = useParams();
  const path = findPath(id);
  const lesson = findLesson(id, lessonId);
  const { state, completeLesson } = useDemo();
  const nav = useNavigate();
  const [answers, setAnswers] = useState({});
  const [showSummary, setShowSummary] = useState(true);
  const selected = answers[lessonId]?.selected ?? null;
  const submitted = answers[lessonId]?.submitted ?? false;
  const selectAnswer = (i) =>
    setAnswers((a) => {
      if (a[lessonId]?.submitted) return a;
      return {
        ...a,
        [lessonId]: { ...a[lessonId], selected: i, submitted: false },
      };
    });
  const submitAnswer = () => {
    if (selected !== null)
      setAnswers((a) => ({
        ...a,
        [lessonId]: { ...a[lessonId], submitted: true },
      }));
  };
  const submittedRef = useRef(submitted);
  submittedRef.current = submitted;
  const lessonRef = useRef(lesson);
  lessonRef.current = lesson;
  const lessonIdRef = useRef(lessonId);
  lessonIdRef.current = lessonId;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const completeAndContinue = () => {
    if (!path || !lesson) return;
    if (!(state.progress[id] || []).includes(lesson.id)) completeLesson(id, lesson.id);
    const nextLesson = path.lessons[index + 1];
    nav(nextLesson ? `/learning-paths/${id}/lessons/${nextLesson.id}` : `/learning-paths/${id}`);
  };
  useEffect(() => {
    const handler = (e) => {
      if (id === "terminal") return;
      if (isTypingTarget() || e.metaKey || e.ctrlKey || e.altKey) return;
      const choiceCount = lessonRef.current?.check?.choices?.length || 0;
      const idx = choiceIndexFromKey(e, choiceCount);
      const currentId = lessonIdRef.current;
      if (idx >= 0 && !submittedRef.current) {
        e.preventDefault();
        setAnswers((a) => ({ ...a, [currentId]: { ...a[currentId], selected: idx, submitted: false } }));
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (submittedRef.current) completeAndContinue();
        else if (selectedRef.current !== null) setAnswers((a) => ({ ...a, [currentId]: { ...a[currentId], submitted: true } }));
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [completeAndContinue]);
  if (!path || !lesson)
    return (
      <Empty title="Lesson not found">
        Return to a learning path and select another lesson.
      </Empty>
    );
  if (id === "terminal")
    return <TerminalLesson path={path} lesson={lesson} />;
  const index = path.lessons.findIndex((l) => l.id === lesson.id);
  const complete = (state.progress[id] || []).includes(lesson.id);
  const move = (offset) => {
    const target = path.lessons[index + offset];
    if (target) nav(`/learning-paths/${id}/lessons/${target.id}`);
  };
  return (
    <>
      <Link className="back-link" to={`/learning-paths/${id}`}>
        ← {path.title}
      </Link>
      <article className="lesson-page lesson-studio-page">
        <div className="lesson-studio-heading"><div><span className="eyebrow">LESSON {index + 1} OF {path.lessons.length} · {path.title}</span><h1>{lesson.title}</h1></div><span className="studio-mono">{lesson.time}</span></div>
        <div className="lesson-workspace">
          <section className="lesson-workspace__theory" aria-label="Lesson theory and guidance">
            <div className="lesson-pane-heading"><span className="eyebrow">01 / THEORY & GUIDANCE</span><button type="button" className="summary-toggle" aria-expanded={showSummary} onClick={() => setShowSummary((value) => !value)}>TL;DR {showSummary ? "−" : "+"}</button></div>
            {showSummary && <div className="lesson-summary"><b>TL;DR · KEY IDEA</b><p>{lesson.summary || lesson.check.explanation}</p></div>}
            <div className="lesson-theory-copy"><h2>Understand the concept</h2><p>{lesson.content}</p>{lesson.contentVi && <p className="lesson-theory-copy__translation" lang="vi">{lesson.contentVi}</p>}</div>
            {lesson.example && <div className="lesson-example"><span className="eyebrow">WORKED EXAMPLE</span><div className="lesson-example__problem">{lesson.example.problem}</div><ol>{lesson.example.steps.map((step, stepIndex) => <li key={stepIndex}>{step}</li>)}</ol><strong>{lesson.example.result}</strong></div>}
            {lesson.code && <div className="lesson-example"><span className="eyebrow">WORKED EXAMPLE</span><pre><code>{lesson.code}</code></pre></div>}
            <div className="lesson-formula-callout"><span className="eyebrow">FORMULA / REMEMBER</span><p>{lesson.formula || lesson.check.explanation}</p></div>
          </section>
          <section className="lesson-workspace__practice" aria-label="Interactive practice">
            <div className="lesson-pane-heading"><span className="eyebrow">02 / KNOWLEDGE CHECK</span><span className="studio-mono">01 QUESTION</span></div>
            <div className="lesson-question"><span className="eyebrow">CHECK YOUR UNDERSTANDING</span><h2>{lesson.check.question}</h2></div>
            <div className="lesson-workspace__options">
              {lesson.check.choices.slice(0, 4).map((choice, i) => <button type="button" key={choice} className="lesson-workspace__option" aria-pressed={selected === i} disabled={submitted} onClick={() => selectAnswer(i)}><kbd>{i + 1}</kbd><span>{choice}</span>{submitted && i === lesson.check.answer && <b className="option-result">CORRECT</b>}</button>)}
            </div>
            {submitted && <div className={`lesson-feedback ${selected === lesson.check.answer ? "is-correct" : "is-incorrect"}`} role="status"><b>{selected === lesson.check.answer ? "Correct answer" : "Review this step"}</b><p>{lesson.check.explanation}</p></div>}
            <button type="button" className="lesson-workspace__submit" disabled={selected === null && !submitted} onClick={submitted ? completeAndContinue : submitAnswer}>{submitted ? "CONTINUE [Enter] →" : "SUBMIT [Enter]"}</button>
            <p className="lesson-shortcut-hint">Press <kbd>1</kbd>–<kbd>4</kbd> to choose · <kbd>Enter</kbd> to submit or continue</p>
          </section>
        </div>
        {canAccessMejin(state.profile.role, "embedded") && (
          <section className="lesson-mejin" aria-label="Mejin lesson tutor">
            <div className="lesson-pane-heading"><span className="eyebrow">03 / MEJIN TUTOR</span><span className="studio-mono">LESSON CONTEXT</span></div>
            <MejinChat context={{ pathId: id, lessonId: lesson.id, lessonTitle: lesson.title, topic: path.title, lessonText: lesson.content }} />
          </section>
        )}
        <div className="lesson-actions">
          <Button
            variant="secondary"
            disabled={!index}
            onClick={() => move(-1)}
          >
            ← Previous
          </Button>
          <div>
            {!complete ? (
              <Button onClick={completeAndContinue}>
                Mark complete ✓
              </Button>
            ) : (
              <span className="completed-note">✓ Lesson completed</span>
            )}
          </div>
          <Button
            variant="secondary"
            disabled={index === path.lessons.length - 1}
            onClick={() => move(1)}
          >
            Next →
          </Button>
        </div>
      </article>
    </>
  );
}
