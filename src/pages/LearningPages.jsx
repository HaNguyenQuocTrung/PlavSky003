import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import { selectTopicDrillQuestions } from "../data/topicDrills";
import { estimateLessonMinutes, getDueReviews, getActiveTrackId, readLearningProfile, scorePlacement, setActiveTrackId, transitionAdaptiveSkill, writeLearningProfile, chooseAdaptiveDifficulty, getCodeLabLanguages } from "../services/learningExperience";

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
      <StudentLearningContinuity />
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
  const studentSub = state.profile.id;
  const connections = (Array.isArray(state.parentStudentConnections)
    ? state.parentStudentConnections
    : []
  ).filter((connection) => connection.studentSub === studentSub || connection.studentEmail?.trim().toLowerCase() === email);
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

export function StudentLearningContinuity() {
  const { preferences } = useSettings();
  const tr = (en, vi) => preferences.language === "VI" ? vi : en;
  const [profile, setProfile] = useState(readLearningProfile);
  const [confidence, setConfidence] = useState("");
  const activeTrackId = getActiveTrackId(profile, paths.map((item) => item.id));
  const path = paths.find((item) => item.id === activeTrackId) || paths[0];
  const skill = profile.skills?.[path.id] || {};
  const due = getDueReviews(profile.skills || {});
  const placement = () => {
    const score = Number(confidence);
    const accuracy = Math.round(score * 25);
    const nextSkill = { ...skill, mastery: accuracy < 60 ? "Needs Review" : "In Progress", accuracy, difficulty: accuracy >= 75 ? 3 : 2, attempts: 0, dueAt: Date.now() };
    const next = { ...profile, activeTrackId: path.id, skills: { ...(profile.skills || {}), [path.id]: nextSkill }, placement: { accuracy, weakAreas: accuracy < 60 ? [path.id] : [], completedAt: Date.now() } };
    setProfile(next);
    writeLearningProfile(next);
    setConfidence("");
  };
  return <section className="curriculum-overview" aria-label={tr("Learning continuity", "Tiếp tục học tập")}>
    <div className="section-head compact"><div><span className="eyebrow">{tr("YOUR MOMENTUM", "ĐÀ TIẾN BỘ")}</span><h2>{tr("Keep your streak going", "Tiếp tục duy trì chuỗi học")}</h2></div><span>{due.length} {tr("reviews due", "bài ôn đến hạn")}</span></div>
    <label>{tr("Choose your track", "Chọn lộ trình")} <select aria-label={tr("Placement track", "Lộ trình đánh giá")} value={path.id} onChange={(event) => { const next = setActiveTrackId(profile, event.target.value); setProfile(next); }}>
      {paths.map((item) => <option key={item.id} value={item.id}>{tr(item.title, item.titleVi)}</option>)}
    </select></label>
    <p className="muted">{tr(`Your placement check will estimate where to begin in ${path.title}.`, `Bài đánh giá sẽ tìm điểm bắt đầu trong ${path.titleVi || path.title}.`)}</p>
    {profile.placement ? <p role="status">{tr("Placement estimate", "Kết quả đánh giá")}: {profile.placement.accuracy}% · {tr(skill.mastery || "In Progress", skill.mastery || "Đang học")} <button type="button" className="summary-toggle" onClick={() => setProfile((current) => ({ ...current, placement: null }))}>{tr("Retake", "Làm lại")}</button></p> : <Card><h3>{tr("Quick placement · about 1 minute", "Đánh giá nhanh · khoảng 1 phút")}</h3><p>{tr("How familiar are you with building a webpage using HTML and CSS?", "Bạn quen thuộc đến mức nào với việc tạo trang web bằng HTML và CSS?")}</p><label>{tr("Choose your confidence", "Chọn mức độ tự tin")} <select aria-label={tr("Placement confidence", "Mức độ tự tin đánh giá đầu vào")} value={confidence} onChange={(event) => setConfidence(event.target.value)}><option value="">{tr("Select a level", "Chọn mức độ")}</option><option value="0">{tr("New to this", "Mới bắt đầu")}</option><option value="1">{tr("Know a little", "Biết một chút")}</option><option value="2">{tr("Some practice", "Đã thực hành")}</option><option value="3">{tr("Comfortable", "Khá tự tin")}</option><option value="4">{tr("Very confident", "Rất tự tin")}</option></select></label><Button disabled={confidence === ""} onClick={placement}>{tr("Set my starting point", "Chọn điểm bắt đầu")}</Button></Card>}
    <div className="lesson-actions"><Button to={`/learning-paths/${path.id}`}>{tr("Open my skill map", "Mở bản đồ kỹ năng")} →</Button>{due.length > 0 && <Button variant="secondary" to="/learning-review/adaptive">{tr("Review due skills", "Ôn kỹ năng đến hạn")} · {due.length}</Button>}</div>
  </section>;
}

export function LearningPaths() {
  const { preferences } = useSettings();
  const { state } = useDemo();
  const [profile, setProfile] = useState(readLearningProfile);
  const [showAllTracks, setShowAllTracks] = useState(false);
  const tr = (en, vi) => preferences.language === "VI" ? (vi || en) : en;
  const activeTrackId = getActiveTrackId(profile, paths.map((path) => path.id));
  const recommended = paths.find((path) => path.id === activeTrackId) || paths[0];
  const done = state.progress[recommended.id] || [];
  const next = recommended.lessons.find((lesson) => !done.includes(lesson.id)) || recommended.lessons[0];
  const pct = pathPercent(state, recommended);
  return (
    <>
      <div className="page-title studio-page-heading">
        <div>
          <span className="eyebrow">{tr("YOUR LEARNING TRACK", "LỘ TRÌNH CỦA BẠN")}</span>
          <h1>{tr("One step at a time.", "Tiến từng bước một.")}</h1>
          <p>{tr("A focused track keeps your next lesson clear. You can explore other tracks after you build momentum.", "Lộ trình tập trung giúp bạn luôn biết bài tiếp theo. Bạn có thể khám phá lộ trình khác sau khi đã bắt nhịp.")}</p>
        </div>
      </div>
      <section className="path-hero studio-path-hero">
        <div><span className="eyebrow">{tr("RECOMMENDED TRACK · BEGINNER", "LỘ TRÌNH ĐỀ XUẤT · CƠ BẢN")}</span><h2>{tr(recommended.title, recommended.titleVi)}</h2><p>{tr(recommended.description, recommended.descriptionVi)}</p><span>{recommended.lessons.length} {tr("short lessons", "bài học ngắn")} · {done.length}/{recommended.lessons.length} {tr("complete", "hoàn tất")}</span></div>
        <div className="path-hero-action"><label>{tr("Active track", "Lộ trình hiện tại")} <select aria-label={tr("Active track", "Lộ trình hiện tại")} value={recommended.id} onChange={(event) => setProfile(setActiveTrackId(profile, event.target.value))}>{paths.map((path) => <option key={path.id} value={path.id}>{tr(path.title, path.titleVi)}</option>)}</select></label><strong className="studio-mono studio-path-percent">{pct}%</strong><span>{tr("TRACK PROGRESS", "TIẾN ĐỘ LỘ TRÌNH")}</span><div className="studio-progress"><i style={{ width: `${pct}%` }} /></div><Button to={`/learning-paths/${recommended.id}/lessons/${next.id}`}>{done.length ? tr("Continue learning", "Học tiếp") : tr("Start learning", "Bắt đầu học")} →</Button></div>
      </section>
      <section className="progression-section"><div className="section-head compact"><div><span className="eyebrow">{tr("YOUR SKILL MAP", "BẢN ĐỒ KỸ NĂNG")}</span><h2>{tr(recommended.title, recommended.titleVi)}</h2></div><Link to={`/learning-paths/${recommended.id}`}>{tr("View track", "Xem lộ trình")} →</Link></div><div className="progression-track">{recommended.lessons.map((lesson, index) => { const complete = done.includes(lesson.id); const current = lesson.id === next.id; return <Link key={lesson.id} to={`/learning-paths/${recommended.id}/lessons/${lesson.id}`} className={`progression-node ${complete ? "is-complete" : current ? "is-current" : "is-upcoming"}`} aria-current={current ? "step" : undefined}><span className="progression-node__marker">{complete ? "✓" : String(index + 1).padStart(2, "0")}</span><span className="progression-node__copy"><b>{tr(lesson.title, lesson.titleVi)}</b><small>{lesson.time} · {complete ? tr("Mastered", "Đã nắm vững") : current ? tr("Ready", "Sẵn sàng") : tr("Up next", "Tiếp theo")}</small></span><span className="progression-node__action">{complete ? "✓" : current ? "START →" : "LOCKED"}</span></Link>; })}</div></section>
      <section className="curriculum-overview student-track-actions"><div className="student-track-actions__buttons"><button type="button" className="summary-toggle student-track-action" aria-expanded={showAllTracks} onClick={() => setShowAllTracks((open) => !open)}>{showAllTracks ? tr("Hide tracks", "Ẩn lộ trình") : tr("Browse all tracks", "Xem tất cả lộ trình")} · {paths.length}</button><Link className="summary-toggle student-track-action" to="/learning-placement">{tr("Optional quick placement · estimate where to begin", "Đánh giá đầu vào tùy chọn · tìm điểm bắt đầu phù hợp")} →</Link></div>{showAllTracks && <div className="student-track-grid">{paths.map((path) => <button className="student-track-card" type="button" key={path.id} aria-pressed={path.id === recommended.id} onClick={() => setProfile(setActiveTrackId(profile, path.id))}><span className="node-dot">{path.id === recommended.id ? "✓" : "↗"}</span><span>{tr(path.title, path.titleVi)}</span><small>{path.lessons.length} {tr("lessons", "bài học")}</small></button>)}</div>}</section>
    </>
  );
}

export function LearningReview() {
  const { mode = "adaptive" } = useParams();
  const { state } = useDemo();
  const { preferences } = useSettings();
  const adaptive = mode !== "mixed";
  const [round, setRound] = useState(0);
  const [selected, setSelected] = useState(null);
  const [result, setResult] = useState(null);
  const [answers, setAnswers] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [profile, setProfile] = useState(readLearningProfile);
  const pool = (state.questionBank || []).filter((question) => question.scope === "system" && question.status === "active");
  const difficulty = chooseAdaptiveDifficulty(Object.values(profile.skills || {}).sort((a, b) => (a.dueAt || 0) - (b.dueAt || 0))[0] || {});
  const questions = useMemo(() => {
    const candidates = adaptive && pool.some((question) => Number.isFinite(Number(question.difficulty)))
      ? pool.filter((question) => !Number.isFinite(Number(question.difficulty)) || Number(question.difficulty) === difficulty)
      : pool;
    return [...candidates].sort(() => Math.random() - 0.5).slice(0, 5);
  }, [state.questionBank, mode, round]);
  const question = questions[round];
  const submit = async () => {
    if (!question || selected === null || result) return;
    try {
      const choiceList = question.choices || question.options || [];
      const checked = IS_AWS_MODE ? await workspaceMutations.checkPracticeQuestion(question.id, selected) : { correct: choiceList[selected] === question.correctAnswer, explanation: question.explanation || "" };
      setResult(checked);
      const topicId = question.topic || question.skill || question.subject || "mixed-review";
      const nextProfile = { ...profile, skills: { ...(profile.skills || {}), [topicId]: transitionAdaptiveSkill(profile.skills?.[topicId] || {}, !!checked.correct) } };
      setProfile(nextProfile); writeLearningProfile(nextProfile);
    } catch (error) { setResult({ correct: false, explanation: error.message || "Could not check this question." }); }
  };
  const advance = () => { if (round >= 4) { setCompleted(true); return; } setAnswers((value) => value + 1); setRound((value) => value + 1); setSelected(null); setResult(null); };
  const reviewSelectedRef = useRef(null);
  reviewSelectedRef.current = selected;
  const reviewResultRef = useRef(null);
  reviewResultRef.current = result;
  const reviewCompletedRef = useRef(false);
  reviewCompletedRef.current = completed;
  const reviewQuestionsRef = useRef([]);
  reviewQuestionsRef.current = questions;
  const reviewRoundRef = useRef(0);
  reviewRoundRef.current = round;
  useEffect(() => {
    const handler = (e) => {
      if (isTypingTarget() || e.metaKey || e.ctrlKey || e.altKey) return;
      if (reviewCompletedRef.current) return;
      const q = reviewQuestionsRef.current[reviewRoundRef.current];
      const choiceCount = Math.min((q?.choices || q?.options || []).length, 4);
      const idx = choiceIndexFromKey(e, choiceCount);
      if (idx >= 0 && !reviewResultRef.current) {
        e.preventDefault();
        setSelected(idx);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (reviewResultRef.current) { advance(); }
        else if (reviewSelectedRef.current !== null) { submit(); }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
  return <><Link className="back-link" to="/learning-paths">← Learning paths</Link><section className="path-hero studio-path-hero"><div><span className="eyebrow">{adaptive ? "ADAPTIVE DRILL" : "MIXED REVIEW"}</span><h1>{adaptive ? "Practice at your pace." : "Connect skills across topics."}</h1><p>{adaptive ? "Five active System Bank questions, selected near your current difficulty." : "Five active System Bank questions sampled across available topics."}</p></div><div className="path-hero-action"><strong className="studio-mono studio-path-percent">{Math.min(answers + 1, 5)} / 5</strong><span>{adaptive ? `DIFFICULTY ${difficulty}` : "MIXED TOPICS"}</span><div className="studio-progress"><i style={{ width: `${Math.min(answers, 5) * 20}%` }} /></div></div></section>
    {completed ? <Card><Empty title="Session complete">Your skill mastery and review schedule have been updated.</Empty><Button to="/learning-paths">Return to dashboard</Button></Card> : question ? <Card><div className="lesson-question"><h2>{question.question || question.prompt || question.title}</h2><small>{question.topic || question.skill || question.subject || "Core skill"}</small></div><div className="lesson-workspace__options">{(question.choices || question.options || []).slice(0, 4).map((choice, index) => <button type="button" key={index} className="lesson-workspace__option" aria-pressed={selected === index} disabled={!!result} onClick={() => setSelected(index)}><kbd>{index + 1}</kbd><span>{typeof choice === "string" ? choice : choice.text}</span></button>)}</div>{result && <div className={`lesson-feedback ${result.correct ? "is-correct" : "is-incorrect"}`} role="status"><b>{result.correct ? "Correct" : "Review this answer"}</b><p>{result.explanation}</p></div>}<Button disabled={selected === null && !result} onClick={result ? advance : submit}>{result ? round >= 4 ? "Finish session" : "Next question →" : "Check answer"}</Button></Card> : <Card><Empty title="No active System Bank questions">Return later when your System Bank has active questions for practice.</Empty></Card>}
    <p className="muted">{preferences.language === "VI" ? "Tiến độ phiên luyện tập được lưu trong hồ sơ học tập trên thiết bị." : "Session answers update your device’s learning profile and review schedule."}</p></>;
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
export const PLACEMENT_QUESTIONS = [
  {
    topicId: "html-css",
    question: "Which element represents the main content of a page?",
    choices: ["<main>", "<div>", "<span>", "<section>"],
    correctAnswer: "<main>",
    explanation: "The <main> element identifies the dominant content of the document.",
  },
  {
    topicId: "html-css",
    question: "What does a class selector begin with in CSS?",
    choices: ["#", ".", ":", "@"],
    correctAnswer: ".",
    explanation: "A period (.) targets an HTML class. The hash (#) targets an id.",
  },
  {
    topicId: "javascript",
    question: "Which keyword prevents a variable from being reassigned?",
    choices: ["var", "let", "const", "static"],
    correctAnswer: "const",
    explanation: "const declares a binding that cannot be reassigned after initialisation.",
  },
  {
    topicId: "javascript",
    question: "Which array method creates a new transformed array without mutating the original?",
    choices: ["push", "splice", "map", "sort"],
    correctAnswer: "map",
    explanation: "map returns a new array by applying a function to each element.",
  },
];
export function LearningPlacement() {
  const [step, setStep] = useState("intro");
  const [qIndex, setQIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [responses, setResponses] = useState([]);
  const [result, setResult] = useState(null);
  const [profile, setProfile] = useState(readLearningProfile);
  const q = PLACEMENT_QUESTIONS[qIndex];
  const selectedRef = useRef(null);
  selectedRef.current = selected;
  const submittedRef = useRef(false);
  submittedRef.current = submitted;
  const submitAnswer = () => {
    if (selectedRef.current === null || submittedRef.current) return;
    setSubmitted(true);
  };
  const advance = () => {
    const correct = selected === q.choices.indexOf(q.correctAnswer) ? 1 : 0;
    const next = [...responses, { topicId: q.topicId, correct, total: 1 }];
    if (qIndex < PLACEMENT_QUESTIONS.length - 1) {
      setResponses(next);
      setQIndex((i) => i + 1);
      setSelected(null);
      setSubmitted(false);
    } else {
      const scored = scorePlacement(next);
      const weakSkills = {};
      scored.topics.forEach((t) => {
        weakSkills[t.topicId] = transitionAdaptiveSkill(profile.skills?.[t.topicId] || {}, t.accuracy >= 60);
      });
      const updated = { ...profile, skills: { ...(profile.skills || {}), ...weakSkills }, placement: { accuracy: scored.accuracy, weakAreas: scored.weakAreas, completedAt: Date.now() } };
      setProfile(updated);
      writeLearningProfile(updated);
      setResult(scored);
      setStep("result");
    }
  };
  useEffect(() => {
    if (step !== "quiz") return;
    const handler = (e) => {
      if (isTypingTarget() || e.metaKey || e.ctrlKey || e.altKey) return;
      if (step === "result") return;
      const idx = choiceIndexFromKey(e, Math.min(q.choices.length, 4));
      if (idx >= 0 && !submittedRef.current) {
        e.preventDefault();
        setSelected(idx);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (submittedRef.current) { advance(); }
        else if (selectedRef.current !== null) { submitAnswer(); }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
  if (step === "result" && result) {
    return (
      <>
        <div className="page-title">
          <div>
            <span className="eyebrow">PLACEMENT COMPLETE</span>
            <h1>Your starting point is set.</h1>
            <p>Score: {result.accuracy}% · {result.weakAreas.length ? `Review recommended: ${result.weakAreas.join(", ")}` : "Strong foundation detected."}</p>
          </div>
        </div>
        <Card>
          <Empty title="Placement complete">
            Your skill profile has been updated. Head to your learning paths to begin.
          </Empty>
          <Button to="/learning-paths">Return to dashboard</Button>
        </Card>
      </>
    );
  }
  if (step === "quiz" && q) {
    const isCorrect = submitted && selected === q.choices.indexOf(q.correctAnswer);
    return (
      <>
        <div className="page-title">
          <div>
            <span className="eyebrow">OPTIONAL PLACEMENT · {qIndex + 1} / {PLACEMENT_QUESTIONS.length}</span>
            <h1>Find your starting point</h1>
          </div>
        </div>
        <Card>
          <div className="lesson-question">
            <span className="eyebrow">CHECK YOUR UNDERSTANDING</span>
            <h2>{q.question}</h2>
          </div>
          <div className="lesson-workspace__options">
            {q.choices.map((choice, i) => (
              <button
                type="button"
                key={choice}
                className={`lesson-workspace__option${submitted && i === q.choices.indexOf(q.correctAnswer) ? " is-correct" : ""}`}
                aria-pressed={selected === i}
                disabled={submitted}
                onClick={() => setSelected(i)}
              >
                <kbd>{i + 1}</kbd>
                <span>{choice}</span>
                {submitted && i === q.choices.indexOf(q.correctAnswer) && <b className="option-result">CORRECT</b>}
              </button>
            ))}
          </div>
          {submitted && (
            <div className={`lesson-feedback ${isCorrect ? "is-correct" : "is-incorrect"}`} role="status">
              <b>{isCorrect ? "Correct" : "Review this answer"}</b>
              <p>{q.explanation}</p>
            </div>
          )}
          {!submitted ? (
            <button
              type="button"
              className="lesson-workspace__submit"
              disabled={selected === null}
              onClick={submitAnswer}
            >
              SUBMIT [Enter]
            </button>
          ) : (
            <button type="button" className="lesson-workspace__submit" onClick={advance}>
              {qIndex < PLACEMENT_QUESTIONS.length - 1 ? "Next question →" : "Finish placement →"}
            </button>
          )}
          <p className="lesson-shortcut-hint">Press <kbd>1</kbd>–4 to choose · <kbd>Enter</kbd> to submit</p>
        </Card>
      </>
    );
  }
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">OPTIONAL PLACEMENT</span>
          <h1>Find your starting point</h1>
          <p>Four quick questions to estimate where to begin. This does not affect your learning history.</p>
        </div>
      </div>
      <StudentLearningContinuity />
      <Card>
        <h3>Quick placement check · about 2 minutes</h3>
        <p>Answer four multiple-choice questions covering HTML, CSS, and JavaScript basics. Your results adjust your starting difficulty — nothing is locked.</p>
        <Button onClick={() => { setStep("quiz"); setQIndex(0); setSelected(null); setSubmitted(false); setResponses([]); }}>
          Start placement →
        </Button>
      </Card>
    </>
  );
}

export function Lesson() {
  const { preferences } = useSettings();
  const { id, lessonId, view } = useParams();
  const path = findPath(id);
  const lesson = findLesson(id, lessonId);
  const { state, completeLesson, completePractice, persistenceStatus, persistenceError } = useDemo();
  const nav = useNavigate();
  const [answers, setAnswers] = useState({});
  const [lessonStep, setLessonStep] = useState(1);
  const [maxLessonStep, setMaxLessonStep] = useState(1);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [labPassed, setLabPassed] = useState(false);
  useEffect(() => {
    setLessonStep(1);
    setMaxLessonStep(1);
    setQuestionIndex(0);
    setLabPassed(false);
    setCompletionError("");
  }, [lessonId]);
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [lessonStep]);
  useEffect(() => setMaxLessonStep((visited) => Math.max(visited, lessonStep)), [lessonStep]);
  const [completionError, setCompletionError] = useState("");
  const [completing, setCompleting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [drillRound, setDrillRound] = useState(0);
  const [drillShuffle, setDrillShuffle] = useState(0);
  const [drillSelected, setDrillSelected] = useState(null);
  const [drillResult, setDrillResult] = useState(null);
  const [drillChecking, setDrillChecking] = useState(false);
  const [drillAnswered, setDrillAnswered] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`topic-drill:${id}:${lessonId}`) || "[]"); } catch { return []; }
  });
  const [learningProfile, setLearningProfile] = useState(readLearningProfile);
  const currentSkill = learningProfile.skills?.[id] || {};
  const [drillMastered, setDrillMastered] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`topic-drill-mastered:${id}:${lessonId}`) || "[]"); } catch { return []; }
  });
  const systemQuestions = (state.questionBank || []).filter((question) => question.scope === "system" && question.status === "active");
  const drillQuestions = useMemo(() => selectTopicDrillQuestions({ questions: systemQuestions, path, lesson, locale: preferences.language === "VI" ? "VI" : "EN", difficulty: chooseAdaptiveDifficulty(currentSkill), answeredIds: drillAnswered, size: 8 }), [state.questionBank, id, lessonId, preferences.language, drillAnswered, drillShuffle, currentSkill.difficulty]);
  const drillQuestion = drillQuestions[drillRound % Math.max(1, drillQuestions.length)];
  const submitDrill = async () => {
    if (!drillQuestion || drillSelected === null || drillChecking || drillResult) return;
    setDrillChecking(true);
    try {
      const result = IS_AWS_MODE
        ? await workspaceMutations.checkPracticeQuestion(drillQuestion.id, drillSelected)
        : { correct: (drillQuestion.choices || drillQuestion.options || [])[drillSelected] === drillQuestion.correctAnswer, correctAnswer: (drillQuestion.choices || drillQuestion.options || []).indexOf(drillQuestion.correctAnswer), explanation: drillQuestion.explanation || "" };
      setDrillResult(result);
      const nextSkill = transitionAdaptiveSkill(currentSkill, !!result.correct);
      const nextProfile = { ...learningProfile, skills: { ...(learningProfile.skills || {}), [id]: nextSkill } };
      setLearningProfile(nextProfile);
      writeLearningProfile(nextProfile);
      if (result.correct) {
        const mastered = [...new Set([...drillMastered, drillQuestion.id])];
        setDrillMastered(mastered);
        localStorage.setItem(`topic-drill-mastered:${id}:${lessonId}`, JSON.stringify(mastered));
      }
    } catch (error) { setCompletionError(error.message || "Could not check this practice question."); }
    finally { setDrillChecking(false); }
  };
  const submissionScrollY = useRef(null);
  const lessonChecks = Array.isArray(lesson?.checks) ? lesson.checks : lesson?.check ? [lesson.check] : [];
  const activeCheck = lessonChecks[questionIndex];
  const answerKey = `${lessonId}:${questionIndex}`;
  const selected = answers[answerKey]?.selected ?? null;
  const submitted = answers[answerKey]?.submitted ?? false;
  const checkResult = answers[answerKey]?.result || null;
  useLayoutEffect(() => {
    if (!submitted || submissionScrollY.current === null) return;
    window.scrollTo({ top: submissionScrollY.current, left: 0, behavior: "instant" });
    submissionScrollY.current = null;
  }, [submitted]);
  const selectAnswer = (i) =>
    setAnswers((a) => {
      if (a[answerKey]?.submitted) return a;
      if (submissionScrollY.current === null) submissionScrollY.current = window.scrollY;
      return {
        ...a,
        [answerKey]: { ...a[answerKey], selected: i, submitted: false },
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
      const profileNow = readLearningProfile();
      const nextSkill = transitionAdaptiveSkill(profileNow.skills?.[id] || {}, !!result.correct);
      const nextProfile = { ...profileNow, skills: { ...(profileNow.skills || {}), [id]: nextSkill } };
      setLearningProfile(nextProfile);
      writeLearningProfile(nextProfile);
      setAnswers((a) => ({ ...a, [answerKey]: { ...a[answerKey], submitted: true, result } }));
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
  const nextLesson = async () => {
    if (!path || !lesson) return;
    if (!(state.progress[id] || []).includes(lesson.id)) {
      setCompleting(true);
      setCompletionError("");
      try {
        const result = await completeLesson(id, lesson.id);
        if (result?.error) { setCompletionError(result.error); return; }
      } catch (error) { setCompletionError(error?.message || "Could not save lesson progress."); return; }
      finally { setCompleting(false); }
    }
    const currentIndex = path.lessons.findIndex((item) => item.id === lesson.id);
    if (currentIndex < 0) {
      setCompletionError("Could not locate this lesson in the learning path.");
      return;
    }
    const nextLesson = path.lessons[currentIndex + 1];
    nav(nextLesson
      ? `/learning-paths/${id}/lessons/${nextLesson.id}`
      : "/learning-paths");
  };
  useEffect(() => {
    const handler = (e) => {
      if (id === "terminal") return;
      if (isTypingTarget() || e.metaKey || e.ctrlKey || e.altKey) return;
      const check = (Array.isArray(lessonRef.current?.checks) ? lessonRef.current.checks : lessonRef.current?.check ? [lessonRef.current.check] : [])[questionIndex];
      const choiceCount = check?.choices?.length || 0;
      const idx = choiceIndexFromKey(e, choiceCount);
      const currentId = lessonIdRef.current;
      if (idx >= 0 && !submittedRef.current) {
        e.preventDefault();
        if (submissionScrollY.current === null) submissionScrollY.current = window.scrollY;
        setAnswers((a) => ({ ...a, [`${currentId}:${questionIndex}`]: { ...a[`${currentId}:${questionIndex}`], selected: idx, submitted: false } }));
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (lessonStep === 2) {
          if (!submittedRef.current && selectedRef.current !== null) submitAnswer();
          else if (submittedRef.current) {
            if (questionIndex < lessonChecks.length - 1) { setQuestionIndex((value) => value + 1); }
            else setLessonStep(lessonRef.current?.code ? 3 : 4);
          }
        } else if (lessonStep === 1) {
          setLessonStep(lessonChecks.length ? 2 : lessonRef.current?.code ? 3 : 4);
        } else if (lessonStep === 3) {
          if (labPassed) setLessonStep(4);
        } else if (lessonStep === 4) nextLesson();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [lessonStep, submitAnswer, questionIndex, lessonChecks.length, nextLesson, labPassed]);
  if (!path || !lesson)
    return (
      <Empty title="Lesson not found">
        Return to a learning path and select another lesson.
      </Empty>
    );
  if (persistenceStatus === "initializing") return <Empty title="Loading lesson progress">Your learning records are being loaded.</Empty>;
  if (persistenceStatus === "blocked") return <Empty title="Lesson unavailable">{persistenceError?.message || "Your learning records could not be loaded."}</Empty>;
  if (id === "terminal") return <TerminalLesson path={path} lesson={lesson} />;
  if (view === "drills") return <><Link className="back-link" to={`/learning-paths/${id}/lessons/${lessonId}`}>← Back to lesson</Link><article className="lesson-page lesson-studio-page"><h1>Topic Drills · {lesson.title}</h1>{drillQuestions.length ? <section className="lesson-topic-drill" aria-label="Topic drill"><p>{drillAnswered.length} answered · {drillMastered.length} mastered</p>{drillQuestion ? <><div className="lesson-question"><h2>{drillQuestion.question || drillQuestion.prompt || drillQuestion.title}</h2></div><div className="lesson-workspace__options">{(drillQuestion.choices || drillQuestion.options || []).slice(0, 4).map((choice, i) => <button type="button" key={`${i}-${choice}`} className="lesson-workspace__option" aria-pressed={drillSelected === i} disabled={!!drillResult || drillChecking} onClick={() => setDrillSelected(i)}><kbd>{i + 1}</kbd><span>{typeof choice === "string" ? choice : choice.text}</span></button>)}</div>{drillResult && <div className={`lesson-feedback ${drillResult.correct ? "is-correct" : "is-incorrect"}`} role="status"><b>{drillResult.correct ? "Correct" : "Review this answer"}</b><p>{drillResult.explanation}</p></div>}<button type="button" className="lesson-workspace__submit" disabled={drillSelected === null || drillChecking || !!drillResult} onClick={submitDrill}>{drillChecking ? "CHECKING…" : "CHECK ANSWER"}</button>{drillResult && <button type="button" className="lesson-workspace__submit" onClick={() => { const next = [...new Set([...drillAnswered, drillQuestion.id])]; setDrillAnswered(next); localStorage.setItem(`topic-drill:${id}:${lessonId}`, JSON.stringify(next)); setDrillSelected(null); setDrillResult(null); setDrillRound((value) => value + 1); }}>Next question →</button>}<button type="button" className="summary-toggle" onClick={() => { setDrillShuffle((value) => value + 1); setDrillRound(0); setDrillSelected(null); setDrillResult(null); }}>New set / shuffle</button></> : <p>No matching active questions are available.</p>}</section> : <p>No extra practice is available.</p>}<Link to={`/learning-paths/${id}/lessons/${lessonId}`}>Return to lesson</Link></article></>;
  const index = path.lessons.findIndex((l) => l.id === lesson.id);
  const complete = (state.progress[id] || []).includes(lesson.id);
  return (
    <>
      <Link className="back-link" to={`/learning-paths/${id}`}>
        ← {preferences.language === "VI" ? (path.titleVi || path.title) : path.title}
      </Link>
      <article className="lesson-page lesson-studio-page">
        <div className="lesson-studio-heading"><div><span className="eyebrow">{preferences.language === "VI" ? `BÀI ${index + 1}/${path.lessons.length} · ${path.titleVi || path.title}` : `LESSON ${index + 1} OF ${path.lessons.length} · ${path.title}`}</span><h1>{preferences.language === "VI" ? (lesson.titleVi || lesson.title) : lesson.title}</h1></div><span className="studio-mono">{estimateLessonMinutes({ content: lesson.content, code: lesson.code, hasCheckpoint: Boolean(lesson.check), })} min</span></div>
        <nav className="lesson-step-indicator" aria-label="Lesson stages"><button type="button" aria-current={lessonStep === 1 ? "step" : undefined} onClick={() => setLessonStep(1)}>1 · Concept</button>{lessonChecks.length > 0 && <button type="button" aria-current={lessonStep === 2 ? "step" : undefined} disabled={maxLessonStep < 2} onClick={() => setLessonStep(2)}>2 · Knowledge Check</button>}{lesson.code && <button type="button" aria-current={lessonStep === 3 ? "step" : undefined} disabled={maxLessonStep < 3} onClick={() => setLessonStep(3)}>{lessonChecks.length ? "3" : "2"} · Code Lab</button>}<button type="button" aria-current={lessonStep === 4 ? "step" : undefined} disabled={maxLessonStep < 4} onClick={() => setLessonStep(4)}>{lessonChecks.length && lesson.code ? "4" : lessonChecks.length || lesson.code ? "3" : "2"} · Wrap-up</button></nav>
        {lessonStep === 1 && <section className="lesson-workspace lesson-workspace--single-step lesson-stage-shell lesson-concept-stage" aria-label="Lesson concept"><div className="lesson-pane-heading"><span className="eyebrow">01 / CONCEPT</span></div><div className="lesson-summary"><b>KEY TAKEAWAY</b><p>{preferences.language === "VI" ? (lesson.summaryVi || lesson.contentVi || lesson.content) : (lesson.summary || lesson.content)}</p></div><div className="lesson-theory-copy"><h2>Understand the concept</h2><p>{preferences.language === "VI" ? (lesson.contentVi || lesson.content) : lesson.content}</p></div>{lesson.example && <div className="lesson-example"><span className="eyebrow">WORKED EXAMPLE</span><div className="lesson-example__problem">{lesson.example.problem}</div><ol>{lesson.example.steps.map((step, stepIndex) => <li key={stepIndex}>{step}</li>)}</ol><strong>{lesson.example.result}</strong></div>}<div className="lesson-navigation-actions"><button type="button" className="lesson-workspace__submit" onClick={() => setLessonStep(lessonChecks.length ? 2 : lesson.code ? 3 : 4)}>{lessonChecks.length ? "Start Knowledge Check →" : lesson.code ? "Continue to Code Lab →" : "Continue to Wrap-up →"}</button></div></section>}
        {lessonStep === 2 && activeCheck && <section className="lesson-workspace lesson-workspace--single-step lesson-stage-shell" aria-label="Knowledge check"><div className="lesson-pane-heading"><span className="eyebrow">02 / KNOWLEDGE CHECK</span><span className="studio-mono">{String(questionIndex + 1).padStart(2, "0")} / {String(lessonChecks.length).padStart(2, "0")} QUESTIONS</span></div><div className="lesson-question"><span className="eyebrow">CHECK YOUR UNDERSTANDING</span><h2>{preferences.language === "VI" ? (activeCheck.questionVi || activeCheck.question) : activeCheck.question}</h2></div><div className="lesson-workspace__options">{(preferences.language === "VI" ? (activeCheck.choicesVi || activeCheck.choices) : activeCheck.choices).slice(0, 4).map((choice, i) => <button type="button" key={choice} className={`lesson-workspace__option ${submitted && i === checkResult?.correctAnswer ? "is-correct" : ""}`} aria-pressed={selected === i} disabled={submitted || checking} onClick={() => selectAnswer(i)}><kbd>{i + 1}</kbd><span>{choice}</span>{submitted && i === checkResult?.correctAnswer && <b className="option-result">CORRECT</b>}</button>)}</div>{submitted && <div className={`lesson-feedback ${checkResult?.correct ? "is-correct" : "is-incorrect"}`} role="status"><b>{checkResult?.correct ? "Correct answer" : "Review this step"}</b><p>{checkResult?.explanation}</p></div>}{completionError && <p className="form-error" role="alert">{completionError}</p>}<button type="button" className="lesson-back-button" onClick={() => questionIndex > 0 ? setQuestionIndex((value) => value - 1) : setLessonStep(1)}>{questionIndex > 0 ? "← Previous question" : "← Back to Concept"}</button>{!submitted ? <button type="button" className="lesson-workspace__submit" disabled={checking || selected === null} onClick={submitAnswer}>{checking ? "CHECKING…" : "SUBMIT [Enter]"}</button> : <button type="button" className="lesson-workspace__submit" onClick={() => questionIndex < lessonChecks.length - 1 ? setQuestionIndex((value) => value + 1) : setLessonStep(lesson.code ? 3 : 4)}>{questionIndex < lessonChecks.length - 1 ? "Next question →" : lesson.code ? "Continue to Code Lab →" : "Continue to Wrap-up →"}</button>}<p className="lesson-shortcut-hint">Press <kbd>1</kbd>–<kbd>4</kbd> to choose · <kbd>Enter</kbd> to submit</p></section>}
        {lesson.code && <section className="lesson-code-stage lesson-stage-shell" aria-label="Code Lab" hidden={lessonStep !== 3}><div className="lesson-pane-heading"><span className="eyebrow">CODE LAB</span></div><CodeExerciseWorkspace exerciseId={`${id}:${lesson.id}`} prompt={`${lesson.title}: ${lesson.content}`} initialCode={lesson.code} expectedOutput={id === "html-css" ? lesson.code : undefined} language={getCodeLabLanguages(id, lesson.id)[0]} allowedLanguages={getCodeLabLanguages(id, lesson.id)} context={{ pathId: id, lessonId: lesson.id, lessonTitle: lesson.title, topic: lesson.title }} onComplete={(value) => completePractice(value)} onCheckResult={setLabPassed}/><div className="lesson-navigation-actions"><button type="button" className="lesson-workspace__submit" disabled={!labPassed} onClick={() => setLessonStep(4)}>Continue to Wrap-up →</button><button type="button" className="lesson-skip-button" onClick={() => setLessonStep(4)}>Skip Code Lab and continue</button></div></section>}
        {lessonStep === 4 && <section className="lesson-wrap-up lesson-stage-shell" aria-label="Lesson wrap-up"><span className="eyebrow">LESSON WRAP-UP</span><h2>{checkResult?.correct ? "Well done — you got it." : "Review complete — keep building your understanding."}</h2><p>{checkResult?.explanation}</p>{lessonChecks.length > 0 && <button type="button" className="lesson-back-button" onClick={() => { setQuestionIndex(lessonChecks.length - 1); setLessonStep(2); }}>← Back to Knowledge Check</button>}<div className="lesson-terms"><h3>Terms you saw</h3><dl>{(id === "html-css" ? [["html", "The root element that contains the page."], ["head", "Metadata and resources for the page."], ["body", "Visible content shown in the browser."], ["header", "Introductory content for a page or section."], ["div", "A generic container used to group content."]] : [["Concept", "The key idea practiced in this lesson."], ["Example", "A small demonstration of the concept."]]).map(([term, definition]) => <div key={term}><dt><code>{`<${term}>`}</code></dt><dd>{definition}</dd></div>)}</dl></div>{completionError && <p className="form-error" role="alert">{completionError}</p>}{complete && <span className="completed-note">✓ Lesson completed</span>}<Button variant="secondary" disabled={completing} onClick={nextLesson}>{completing ? "SAVING…" : "Next lesson →"}</Button>{drillQuestions.length > 0 && <Button to={`/learning-paths/${id}/lessons/${lessonId}/drills`} variant="secondary">Optional topic drills →</Button>}</section>}
      </article>
    </>
  );
}
