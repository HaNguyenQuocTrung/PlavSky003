import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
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
import { useSettings, useUiText } from "../context/SettingsContext";
import { IS_AWS_MODE } from "../config/appMode";
import { CodeExerciseWorkspace } from "../components/CodeExerciseWorkspace";
import { checkDemoAnswer } from "../services/demoAssessment";
import { workspaceMutations } from "../repositories/workspaceMutations";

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
  const { state, persistenceStatus, persistenceError } = useDemo();
  const { t, preferences } = useSettings();
  const tr = (en, vi) => preferences.language === "VI" ? (vi || en) : en;
  if (persistenceStatus === "initializing") return <Empty title={t("Loading your workspace", "Đang tải không gian học tập")}>{t("Your learning progress and recent activity are being loaded.", "Tiến độ học tập và hoạt động gần đây đang được tải.")}</Empty>;
  if (persistenceStatus === "blocked") return <Empty title={t("Workspace unavailable", "Không thể tải không gian học tập")}>{persistenceError?.message || t("Your learning records could not be loaded. Please try again.", "Không thể tải dữ liệu học tập. Vui lòng thử lại.")}</Empty>;
  const role = state.profile.role || "Student";
  if (role === "Teacher") return <TeacherDashboard name={state.profile.name} />;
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
      <div className="student-dashboard-sections">
      <section className="progression-section">
        <div className="section-head compact"><div><span className="eyebrow">{t("pickUp")}</span><h2>{tr(active.title, active.titleVi)}</h2></div><Link to={`/learning-paths/${active.id}`}>{t("viewCurriculum")} →</Link></div>
        <div className="progression-track">
          {active.lessons.map((lesson, index) => {
            const completed = (state.progress[active.id] || []).includes(lesson.id);
            const current = !completed && active.lessons.find((item) => !(state.progress[active.id] || []).includes(item.id))?.id === lesson.id;
            return <Link key={lesson.id} to={`/learning-paths/${active.id}/lessons/${lesson.id}`} className={`progression-node ${completed ? "is-complete" : current ? "is-current" : "is-upcoming"}`} aria-current={current ? "step" : undefined}>
              <span className="progression-node__marker">{completed ? "✓" : String(index + 1).padStart(2, "0")}</span>
              <span className="progression-node__copy"><b>{tr(lesson.title, lesson.titleVi)}</b><small>{lesson.time} · {completed ? t("completed") : current ? t("readyContinue") : t("upNext")}</small></span>
              {current && <span className="progression-node__action">{activeDoneCount ? t("continue") : t("start")} →</span>}
            </Link>;
          })}
        </div>
        <div className="progression-footer"><span>{active.lessons.filter((lesson) => (state.progress[active.id] || []).includes(lesson.id)).length} / {active.lessons.length} {t("nodesComplete")}</span><div className="studio-progress"><i style={{ width: `${pct}%` }} /></div><span className="studio-mono">{pct}%</span></div>
      </section>
      <section className="curriculum-overview">
        <div className="section-head compact"><div><span className="eyebrow">{t("yourCurriculum")}</span><h2>{t("learningPaths")}</h2></div><Link to="/learning-paths">{t("browseAll")} →</Link></div>
        {paths.map((path) => <details className="curriculum-accordion" key={path.id} open={path.id === active.id}>
          <summary><span><b>{tr(path.title, path.titleVi)}</b><small>{tr(path.domain, "Lập trình")} · {path.duration}</small></span><span className="curriculum-accordion__progress">{(state.progress[path.id] || []).length}/{path.lessons.length} · {pathPercent(state, path)}%</span></summary>
          <div className="curriculum-accordion__body">{path.lessons.map((lesson, index) => { const complete = (state.progress[path.id] || []).includes(lesson.id); return <Link key={lesson.id} to={`/learning-paths/${path.id}/lessons/${lesson.id}`}><span className={`node-dot ${complete ? "is-complete" : ""}`}>{complete ? "✓" : index + 1}</span><span>{tr(lesson.title, lesson.titleVi)}</span><small>{complete ? t("completed") : lesson.time}</small></Link>; })}</div>
        </details>)}
      </section>
      <section className="recent-ledger"><div className="section-head compact"><h2>{t("recentActivity")}</h2><Link to="/history">{t("openHistory")} →</Link></div>{state.history.length ? state.history.slice(0, 5).map((item) => <div className="studio-ledger-row" key={item.id}><span className="ledger-state">✓</span><div><b>{item.label}</b><small>{item.detail}</small></div><time>{new Date(item.date).toLocaleDateString()}</time></div>) : <Empty title={t("noActivity")}>{t("completeLesson")}</Empty>}</section>
      <StudentConnections />
      </div>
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
  const { t, preferences } = useSettings();
  const { state, getTeacherAssignmentSubmissions } = useDemo();
  const tr = (en, vi) => preferences.language === "VI" ? vi : en;
  const email = (state.profile.email || "").trim().toLowerCase();
  const classrooms = (Array.isArray(state.classrooms) ? state.classrooms : [])
    .filter((item) => item.teacherEmail === email);
  const assignments = (Array.isArray(state.assignments) ? state.assignments : [])
    .filter((item) => item.teacherEmail === email);
  const students = new Set(classrooms.flatMap((item) => Array.isArray(item.members) ? item.members : []));
  const activeAssignments = assignments.filter((item) => item.status === "published");
  const recentSubmissions = assignments.flatMap((assignment) =>
    getTeacherAssignmentSubmissions(assignment.id)
      .filter((submission) => submission.status === "submitted")
      .map((submission) => ({ ...submission, assignmentTitle: assignment.title })),
  ).sort((a, b) => new Date(b.submittedAt || b.updatedAt || 0) - new Date(a.submittedAt || a.updatedAt || 0)).slice(0, 5);
  const pendingReviews = assignments.reduce((total, assignment) =>
    total + getTeacherAssignmentSubmissions(assignment.id).filter((item) => item.status === "submitted").length, 0);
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
      <section className="teacher-overview-kpis" aria-label={tr("Teaching overview metrics", "Chỉ số tổng quan giảng dạy")}>
        {[
          [tr("Classrooms", "Lớp học"), classrooms.length, "▦"],
          [tr("Total Students", "Tổng học sinh"), students.size, "♙"],
          [tr("Active Assignments", "Bài tập đang hoạt động"), activeAssignments.length, "▣"],
          [tr("Pending Reviews", "Bài cần chấm"), pendingReviews, "◷"],
        ].map(([label, value, icon]) => <Card className="teacher-kpi-card" key={label}><span aria-hidden="true">{icon}</span><small>{label}</small><strong>{value}</strong></Card>)}
      </section>
      <div className="teacher-overview-grid">
        <Card className="teacher-overview-panel teacher-submissions-panel">
          <div className="section-head compact"><div><span className="eyebrow">{tr("REVIEW QUEUE", "HÀNG ĐỢI CHẤM BÀI")}</span><h2>{tr("Recent student submissions", "Bài nộp gần đây")}</h2></div><span className="teacher-panel-count">{pendingReviews}</span></div>
          {recentSubmissions.length ? <div className="teacher-overview-list">{recentSubmissions.map((submission) => <Link className="teacher-overview-row" key={submission.id} to={`/assignments/${submission.assignmentId}/submissions`}><span><b>{submission.studentName || submission.studentEmail}</b><small>{submission.assignmentTitle}</small></span><span>{tr("Review", "Chấm bài")} →</span></Link>)}</div> : <p className="teacher-empty-note">{tr("No submissions need grading right now.", "Hiện chưa có bài nộp nào cần chấm.")}</p>}
          <Link className="teacher-panel-link" to="/teacher-analytics">{tr("View teaching analytics", "Xem phân tích giảng dạy")} →</Link>
        </Card>
        <Card className="teacher-overview-panel">
          <div className="section-head compact"><div><span className="eyebrow">{tr("YOUR TEACHING SPACE", "KHÔNG GIAN GIẢNG DẠY")}</span><h2>{tr("Your classrooms", "Lớp học của bạn")}</h2></div><Link to="/classrooms">{tr("Manage", "Quản lý")} →</Link></div>
          {classrooms.length ? <div className="teacher-overview-list">{classrooms.slice(0, 5).map((classroom) => <Link className="teacher-overview-row" key={classroom.id} to="/classrooms"><span><b>{classroom.name}</b><small>{classroom.subject} · {classroom.gradeLevel}</small></span><span>{(classroom.members || []).length} {tr("students", "học sinh")}</span></Link>)}</div> : <div className="teacher-empty-classroom"><p className="teacher-empty-note">{tr("Your classroom space is ready. Create a class to invite students and organize learning.", "Không gian lớp học đã sẵn sàng. Hãy tạo lớp để mời học sinh và tổ chức việc học.")}</p><Button to="/classrooms">＋ {tr("Create Classroom", "Tạo lớp học")}</Button></div>}
          <div className="teacher-quick-actions"><h3>{tr("Quick actions", "Thao tác nhanh")}</h3><Link to="/assignments">＋ {tr("Create assignment", "Tạo bài tập")}</Link><Link to="/question-bank">＋ {tr("Manage Question Bank", "Quản lý ngân hàng câu hỏi")}</Link><Link to="/classrooms">＋ {tr("Create classroom", "Tạo lớp học")}</Link></div>
        </Card>
      </div>
    </>
  );
}

function StudentConnections() {
  const {
    state,
    respondToParentConnection,
    removeParentConnection,
  } = useDemo();
  const { t } = useSettings();
  const [error, setError] = useState("");
  const email = state.profile.email.trim().toLowerCase();
  const connections = (Array.isArray(state.parentStudentConnections)
    ? state.parentStudentConnections
    : []
  ).filter(
    (connection) => connection.studentEmail === email,
  );
  const accounts = getStoredAccounts(state);
  const respond = async (id, status) => {
    const result = await respondToParentConnection(id, status);
    const errorKeys = {
      "This connection response is not available.": "parentConnectionResponseUnavailable",
      "This request is no longer pending.": "parentConnectionNoLongerPending",
      "You are already connected to another Parent.": "alreadyConnectedToAnotherParent",
    };
    setError(result.error ? t(errorKeys[result.error] || result.error) : "");
  };

  return (
    <>
      <section className="connection-list">
        <div className="section-head compact">
          <h2>{t("parentConnections")}</h2>
        </div>
        <p className="muted">
          {t("parentConnectionsDescription")}
        </p>
        {error && <p className="form-error">{error}</p>}
        {connections.length === 0 ? (
          <Card>
            <Empty title={t("noParentConnectionRequests")}>
              {t("parentConnectionRequestsHelp")}
            </Empty>
          </Card>
        ) : (
          connections.map((connection) => {
            const parent = accounts.find(
              (account) => account.email === connection.parentEmail,
            );
            const isPending = connection.status === "pending";
            return (
              <Card className="connection-record" key={connection.id} data-notification-target={connection.id}>
                <div className="connection-record-heading">
                  <div>
            <h3>{parent?.profile.name || connection.parentName || t("parentAccount")}</h3>
                    {parent?.profile.email && (
                      <p className="muted">{parent.profile.email}</p>
                    )}
                  </div>
                  <span className={`connection-status ${connection.status}`}>
                    {t(connection.status)}
                  </span>
                </div>
                {isPending && (
                  <>
                    <p className="muted">
                      {t("approveParentOverview")}
                    </p>
                    <div className="connection-actions">
                      <Button onClick={() => respond(connection.id, "approved")}>
                        {t("approve")}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => respond(connection.id, "rejected")}
                      >
                        {t("reject")}
                      </Button>
                    </div>
                  </>
                )}
                {connection.status === "approved" && (
                  <>
                    <p className="muted">
                      {t("parentCanViewOverview")}
                    </p>
                    <Button
                      variant="ghost"
                      onClick={() => removeParentConnection(connection.id)}
                    >
                      {t("disconnectParent")}
                    </Button>
                  </>
                )}
                {connection.status === "rejected" && (
                  <p className="muted">
                    {t("rejectedParentConnection")}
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
  const { preferences } = useSettings();
  const { state } = useDemo();
  const tr = (en, vi) => preferences.language === "VI" ? (vi || en) : en;
  const domainVi = { "Web Development": "Phát triển Web", "General Programming": "Lập trình tổng quát", "Game Development": "Phát triển trò chơi", "Mobile Development": "Phát triển ứng dụng di động" };
  const [term, setTerm] = useState("");
  const [level, setLevel] = useState("All");
  const [domain, setDomain] = useState("All");
  const query = term.trim().toLowerCase();
  const result = paths.filter((p) => {
    const matchesLevel = level === "All" || p.level === level;
    const matchesDomain = domain === "All" || p.domain === domain;
    const matchesSearch =
      !query ||
      `${p.title} ${p.titleVi || ""}`.toLowerCase().includes(query) ||
      p.lessons.some((l) => `${l.title} ${l.titleVi || ""}`.toLowerCase().includes(query));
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
          <span className="eyebrow">{tr("CODING & PROGRAMMING", "LẬP TRÌNH & PHÁT TRIỂN PHẦN MỀM")}</span>
          <h1>{tr("Choose a learning path.", "Chọn lộ trình học tập.")}</h1>
          <p>{tr("Build programming skills through guided lessons and practical examples.", "Phát triển kỹ năng lập trình qua bài học có hướng dẫn và ví dụ thực tế.")}</p>
        </div>
      </div>
      <div className="filters curriculum-filters">
        <input
          type="search"
          aria-label={tr("Search learning paths and lessons", "Tìm lộ trình và bài học")}
          placeholder={tr("Search coding paths or lessons", "Tìm lộ trình hoặc bài học lập trình") }
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        <select
          aria-label={tr("Filter by level", "Lọc theo cấp độ")}
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option value="All">{tr("All levels", "Tất cả cấp độ")}</option>
          {[...new Set(paths.map((path) => path.level))].map((item) => <option key={item} value={item}>{tr(item, item === "Beginner" ? "Cơ bản" : item)}</option>)}
        </select>
        <select
          aria-label={tr("Filter by domain", "Lọc theo lĩnh vực")}
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
        >
          <option value="All">{tr("All topics", "Tất cả lĩnh vực")}</option>
          {PATH_DOMAINS.map((label) => (
            <option key={label} value={label}>{tr(label, domainVi[label] || label)}</option>
          ))}
        </select>
      </div>
      <p className="curriculum-result-count" role="status">{tr(`${result.length} learning paths found`, `Tìm thấy ${result.length} lộ trình học`)}</p>
      {grouped.length ? (
        grouped.map((group) => (
          <details key={group.label} className="path-domain studio-path-domain curriculum-domain-group" open={query ? true : undefined}>
            <summary className="curriculum-domain-summary"><span><span className="eyebrow">{tr("CURRICULUM SECTION", "CHỦ ĐỀ HỌC TẬP")}</span><b>{tr(group.label, domainVi[group.label] || group.label)}</b></span><small>{group.items.length} {tr("paths", "lộ trình")}</small></summary>
            {group.items.map((path) => <details className="curriculum-accordion" key={path.id}>
              <summary><span><b>{tr(path.title, path.titleVi)}</b><small>{tr(path.description, path.descriptionVi)}</small></span><span className="curriculum-accordion__progress">{path.lessons.length} {tr("lessons", "bài học")}</span></summary>
<<<<<<< Updated upstream
              <div className="curriculum-accordion__body">{path.lessons.map((lesson, index) => <Link key={lesson.id} to={`/learning-paths/${path.id}/lessons/${lesson.id}`}><span className="node-dot">{index + 1}</span><span>{tr(lesson.title, lesson.titleVi)}</span><small>{lesson.time}</small></Link>)}</div>
<<<<<<< HEAD
              <div className="curriculum-accordion__footer"><Link to={`/learning-paths/${path.id}`}>{tr("Open full progression", "Mở toàn bộ lộ trình")} →</Link></div>
=======
              <div className="curriculum-accordion__footer"><Link to={`/learning-paths/${path.id}`}>Open full progression →</Link></div>
=======
              <div className="curriculum-accordion__body">{path.lessons.map((lesson, index) => { const complete = (state.progress[path.id] || []).includes(lesson.id); return <Link key={lesson.id} to={`/learning-paths/${path.id}/lessons/${lesson.id}`}><span className={`node-dot${complete ? " is-complete" : ""}`}>{complete ? "✓" : index + 1}</span><span>{tr(lesson.title, lesson.titleVi)}</span><small>{complete ? tr("Completed", "Đã hoàn thành") : lesson.time}</small></Link>; })}</div>
              <div className="curriculum-accordion__footer"><Link to={`/learning-paths/${path.id}`}>{tr("Open full progression", "Mở toàn bộ lộ trình")} →</Link></div>
>>>>>>> Stashed changes
>>>>>>> origin/Tung-branch2
            </details>)}
          </details>
        ))
      ) : (
        <Empty title={tr("No paths found", "Không tìm thấy lộ trình")}>
          {tr("Try another search term or clear the filters.", "Hãy thử từ khóa khác hoặc xóa bộ lọc.")}
        </Empty>
      )}
    </>
  );
}
export function PathDetail() {
  const { preferences } = useSettings();
  const tr = useUiText();
  const { id } = useParams();
  const path = findPath(id);
  const { state, resetPath, persistenceStatus, persistenceError } = useDemo();
  const [confirm, setConfirm] = useState(false);
  if (!path)
    return (
      <Empty title="Path not found">This learning path is not available.</Empty>
    );
  if (persistenceStatus === "initializing") return <Empty title="Loading learning progress">Your learning path is being loaded.</Empty>;
  if (persistenceStatus === "blocked") return <Empty title="Learning progress unavailable">{persistenceError?.message || "Your learning progress could not be loaded."}</Empty>;
  const done = state.progress[path.id] || [];
  const pct = pathPercent(state, path);
  const next = path.lessons.find((l) => !done.includes(l.id)) || path.lessons[0];
  return (
    <>
      <Link className="back-link" to="/learning-paths">
        ← {preferences.language === "VI" ? "Tất cả lộ trình" : "All paths"}
      </Link>
      <section className="path-hero studio-path-hero">
        <div>
          <span className="eyebrow">{preferences.language === "VI" ? "LỘ TRÌNH HỌC · LẬP TRÌNH" : `LEARNING PATH · ${path.domain}`}</span>
          <h1>{preferences.language === "VI" ? (path.titleVi || path.title) : path.title}</h1>
          <p>{preferences.language === "VI" ? (path.descriptionVi || path.description) : path.description}</p>
          <span>{path.lessons.length} {preferences.language === "VI" ? "bài học" : "lessons"} · {path.duration}</span>
        </div>
        <div className="path-hero-action">
          <strong className="studio-mono studio-path-percent">{pct}%</strong><span>PATH COMPLETE</span>
          <div className="studio-progress"><i style={{ width: `${pct}%` }} /></div>
          <Button to={`/learning-paths/${path.id}/lessons/${next.id}`}>{pct ? "Continue" : "Start"} →</Button>
        </div>
      </section>
      <div className="lesson-section-head studio-section-head">
        <div>
          <h2>{preferences.language === "VI" ? "Bài học" : "Lessons"}</h2>
          <p>{preferences.language === "VI" ? "Học lần lượt theo tiến độ của bạn." : "Move through the sequence at your own pace."}</p>
        </div>
        {!IS_AWS_MODE && confirm ? (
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
        ) : !IS_AWS_MODE ? (
          <Button variant="ghost" onClick={() => setConfirm(true)}>
            Reset path progress
          </Button>
        ) : null}
      </div>
      <div className="progression-track progression-track--detail">
        {path.lessons.map((lesson, index) => {
          const complete = done.includes(lesson.id);
          const current = !complete && lesson.id === next.id;
          return <Link key={lesson.id} to={`/learning-paths/${path.id}/lessons/${lesson.id}`} className={`progression-node ${complete ? "is-complete" : current ? "is-current" : "is-upcoming"}`} aria-current={current ? "step" : undefined}>
            <span className="progression-node__marker">{complete ? "✓" : String(index + 1).padStart(2, "0")}</span>
            <span className="progression-node__copy"><b>{tr(lesson.title, lesson.titleVi)}</b><small>{lesson.time} · {complete ? "Completed" : current ? "Current lesson" : "Upcoming"}</small></span>
            <span className="progression-node__action">{complete ? "REVIEW" : current ? "START / CONTINUE" : "OPEN"} →</span>
          </Link>;
        })}
      </div>
    </>
  );
}
export function Lesson() {
  const { preferences } = useSettings();
  const { id, lessonId } = useParams();
  const path = findPath(id);
  const lesson = findLesson(id, lessonId);
  const { state, completeLesson, completePractice, persistenceStatus, persistenceError } = useDemo();
  const nav = useNavigate();
  const [answers, setAnswers] = useState({});
  const [showSummary, setShowSummary] = useState(true);
  const [completionError, setCompletionError] = useState("");
  const [completing, setCompleting] = useState(false);
  const [checkResult, setCheckResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const submissionScrollY = useRef(null);
  const selected = answers[lessonId]?.selected ?? null;
  const submitted = answers[lessonId]?.submitted ?? false;
  useLayoutEffect(() => {
    if (!submitted || submissionScrollY.current === null) return;
    window.scrollTo({ top: submissionScrollY.current, left: 0, behavior: "instant" });
    submissionScrollY.current = null;
  }, [submitted]);
  const selectAnswer = (i) =>
    setAnswers((a) => {
      if (a[lessonId]?.submitted) return a;
      if (submissionScrollY.current === null) submissionScrollY.current = window.scrollY;
      return {
        ...a,
        [lessonId]: { ...a[lessonId], selected: i, submitted: false },
      };
    });
  const submitAnswer = async () => {
    if (selected === null || checking || submitted) return;
    if (submissionScrollY.current === null) submissionScrollY.current = window.scrollY;
    setChecking(true);
    setCompletionError("");
    try {
      const result = IS_AWS_MODE
        ? await workspaceMutations.checkLesson(lessonId, selected)
        : await checkDemoAnswer("lessonChecks", lessonId, selected);
      setCheckResult(result);
      setAnswers((a) => ({ ...a, [lessonId]: { ...a[lessonId], submitted: true } }));
    } catch (error) {
      setCompletionError(error.message || "Could not check this answer.");
    } finally {
      setChecking(false);
    }
  };
  const submittedRef = useRef(submitted);
  submittedRef.current = submitted;
  const lessonRef = useRef(lesson);
  lessonRef.current = lesson;
  const lessonIdRef = useRef(lessonId);
  lessonIdRef.current = lessonId;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const completeAndContinue = async () => {
    if (!path || !lesson) return;
<<<<<<< HEAD
    if (!(state.progress[id] || []).includes(lesson.id)) {
      setCompleting(true);
      const result = await completeLesson(id, lesson.id);
      setCompleting(false);
      if (result?.error) { setCompletionError(result.error); return; }
    }
    setCompletionError("");
=======
<<<<<<< Updated upstream
    if (!(state.progress[id] || []).includes(lesson.id)) completeLesson(id, lesson.id);
>>>>>>> origin/Tung-branch2
    const nextLesson = path.lessons[index + 1];
    nav(nextLesson ? `/learning-paths/${id}/lessons/${nextLesson.id}` : `/learning-paths/${id}`);
=======
    if (!(state.progress[id] || []).includes(lesson.id)) {
      setCompleting(true);
      const result = await completeLesson(id, lesson.id);
      setCompleting(false);
      if (result?.error) { setCompletionError(result.error); return; }
    }
    setCompletionError("");
    const currentIndex = path.lessons.findIndex((item) => item.id === lesson.id);
    const nextLesson = path.lessons[currentIndex + 1];
    nav(nextLesson
      ? `/learning-paths/${id}/lessons/${nextLesson.id}`
      : "/learning-paths");
>>>>>>> Stashed changes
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
        if (submissionScrollY.current === null) submissionScrollY.current = window.scrollY;
        setAnswers((a) => ({ ...a, [currentId]: { ...a[currentId], selected: idx, submitted: false } }));
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (submittedRef.current) completeAndContinue();
        else if (selectedRef.current !== null) submitAnswer();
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
  if (persistenceStatus === "initializing") return <Empty title="Loading lesson progress">Your learning records are being loaded.</Empty>;
  if (persistenceStatus === "blocked") return <Empty title="Lesson unavailable">{persistenceError?.message || "Your learning records could not be loaded."}</Empty>;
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
        ← {preferences.language === "VI" ? (path.titleVi || path.title) : path.title}
      </Link>
      <article className="lesson-page lesson-studio-page">
        <div className="lesson-studio-heading"><div><span className="eyebrow">{preferences.language === "VI" ? `BÀI ${index + 1}/${path.lessons.length} · ${path.titleVi || path.title}` : `LESSON ${index + 1} OF ${path.lessons.length} · ${path.title}`}</span><h1>{preferences.language === "VI" ? (lesson.titleVi || lesson.title) : lesson.title}</h1></div><span className="studio-mono">{lesson.time}</span></div>
        <div className="lesson-workspace">
          <section className="lesson-workspace__theory" aria-label="Lesson theory and guidance">
            <div className="lesson-pane-heading"><span className="eyebrow">01 / THEORY & GUIDANCE</span><button type="button" className="summary-toggle" aria-expanded={showSummary} onClick={() => setShowSummary((value) => !value)}>TL;DR {showSummary ? "−" : "+"}</button></div>
            {showSummary && <div className="lesson-summary"><b>TL;DR · KEY IDEA</b><p>{preferences.language === "VI" ? (lesson.summaryVi || lesson.contentVi || lesson.content) : (lesson.summary || lesson.content)}</p></div>}
            <div className="lesson-theory-copy"><h2>Understand the concept</h2><p>{preferences.language === "VI" ? (lesson.contentVi || lesson.content) : lesson.content}</p></div>
            {lesson.example && <div className="lesson-example"><span className="eyebrow">WORKED EXAMPLE</span><div className="lesson-example__problem">{lesson.example.problem}</div><ol>{lesson.example.steps.map((step, stepIndex) => <li key={stepIndex}>{step}</li>)}</ol><strong>{lesson.example.result}</strong></div>}
            {lesson.code && <div className="lesson-example"><span className="eyebrow">WORKED EXAMPLE</span><pre><code>{lesson.code}</code></pre></div>}
          <CodeExerciseWorkspace exerciseId={`${id}:${lesson.id}`} prompt={`${lesson.title}: ${lesson.content}`} initialCode={lesson.code} language={id === "html-css" ? (lesson.id.includes("css") || lesson.id.includes("layout") || lesson.id.includes("responsive") ? "css" : "html") : id === "python" ? "python" : id === "javascript" ? "javascript" : "logic"} context={{ pathId: id, lessonId: lesson.id, lessonTitle: lesson.title, topic: lesson.title }} onComplete={(value) => completePractice(value)} />
            <div className="lesson-formula-callout"><span className="eyebrow">FORMULA / REMEMBER</span><p>{preferences.language === "VI" ? (lesson.formulaVi || lesson.contentVi || lesson.content) : (lesson.formula || lesson.content)}</p></div>
          </section>
          <section className="lesson-workspace__practice" aria-label="Interactive practice">
            <div className="lesson-pane-heading"><span className="eyebrow">02 / KNOWLEDGE CHECK</span><span className="studio-mono">01 QUESTION</span></div>
            <div className="lesson-question"><span className="eyebrow">{preferences.language === "VI" ? "KIỂM TRA MỨC ĐỘ HIỂU BÀI" : "CHECK YOUR UNDERSTANDING"}</span><h2>{preferences.language === "VI" ? (lesson.check.questionVi || lesson.check.question) : lesson.check.question}</h2></div>
            <div className="lesson-workspace__options">
              {(preferences.language === "VI" ? (lesson.check.choicesVi || lesson.check.choices) : lesson.check.choices).slice(0, 4).map((choice, i) => <button type="button" key={choice} className={`lesson-workspace__option ${submitted && i === checkResult?.correctAnswer ? "is-correct" : ""}`} aria-pressed={selected === i} disabled={submitted || checking} onClick={() => selectAnswer(i)}><kbd>{i + 1}</kbd><span>{choice}</span>{submitted && i === checkResult?.correctAnswer && <b className="option-result">{preferences.language === "VI" ? "ĐÚNG" : "CORRECT"}</b>}</button>)}
            </div>
            {submitted && <div className={`lesson-feedback ${checkResult?.correct ? "is-correct" : "is-incorrect"}`} role="status"><b>{preferences.language === "VI" ? (checkResult?.correct ? "Đáp án chính xác" : "Hãy xem lại bước này") : (checkResult?.correct ? "Correct answer" : "Review this step")}</b><p>{preferences.language === "VI" ? (checkResult?.explanationVi || checkResult?.explanation) : checkResult?.explanation}</p></div>}
            {completionError && <p className="form-error" role="alert">{completionError}</p>}
            <button type="button" className="lesson-workspace__submit" disabled={completing || checking || (selected === null && !submitted)} onClick={submitted ? completeAndContinue : submitAnswer}>{checking ? "CHECKING…" : completing ? "SAVING…" : submitted ? "CONTINUE [Enter] →" : "SUBMIT [Enter]"}</button>
            <p className="lesson-shortcut-hint">Press <kbd>1</kbd>–<kbd>4</kbd> to choose · <kbd>Enter</kbd> to submit or continue</p>
          </section>
        </div>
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
              <Button onClick={completeAndContinue} disabled={completing}>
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
