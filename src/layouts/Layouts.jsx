import { useCallback, useEffect, useRef, useState } from "react";
import {
  NavLink,
  Link,
  Outlet,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { Logo } from "../components/BrandLogo";
import { useDemo } from "../context/DemoContext";
import { PlavSkyAIWidget } from "../components/PlavSkyAIChat";
import { GlobalFeedback } from "../components/GlobalFeedback";
import { SettingsDrawer } from "../components/SettingsDrawer";
import { useSettings, useUiText } from "../context/SettingsContext";
import { useAuth } from "../context/AuthContext";
import { WorkspaceErrorBoundary } from "../components/WorkspaceErrorBoundary";
import { NotificationBell } from "../components/NotificationBell";
import { paths, quizzes, practiceQuestions } from "../data/learningData";
import { useGoals } from "../context/GoalsContext";
import { IS_AWS_MODE } from "../config/appMode";
const navTranslationKeys = {
  Overview: "overview", Classrooms: "classrooms", Assignments: "assignments",
  "My Goals": "goals", "Learning paths": "learningPaths", "PlavSky AI": "ai",
  Practice: "practice", Quizzes: "quizzes", Progress: "progress", History: "history",
  Accounts: "accounts", "Parent–Student Connections": "connections", Questions: "questions",
  Feedback: "feedback", "Registration Codes": "registrationCodes", "Activity History": "activity",
  "Question Bank": "questionBank", Analytics: "analytics", "Student connections": "studentConnections",
  "Learning overview": "learningOverview", "Learning goals": "learningGoals",
};
const navIconPaths = {
  Overview: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z",
  Classrooms: "M3 21h18M5 21V5h14v16M9 9h2m2 0h2m-6 4h2m2 0h2m-6 4h2m2 0h2",
  Assignments: "M8 4h8l4 4v13H4V4h4m0-1v6h8V3m-8 9h8m-8 4h8",
  "My Goals": "M12 3v18m-9-9h18M5.6 5.6l12.8 12.8m0-12.8L5.6 18.4",
  "Learning paths": "M4 19V5m0 14h16M8 15l4-5 3 3 5-7",
  "PlavSky AI": "M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1M9 9h6v6H9z",
  Practice: "m4 17 5-5 3 3 7-8m-5 0h5v5",
  Quizzes: "M9 11l2 2 4-4m5 3a8 8 0 1 1-16 0 8 8 0 0 1 16 0z",
  Progress: "M3 12a9 9 0 1 0 9-9v9zM12 3v9h9",
  History: "M3 12a9 9 0 1 0 2.6-6.4L3 8m0-5v5h5m4-1v5l3 2",
  Accounts: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8m6-7a4 4 0 0 1 0 8m2 3h2a3 3 0 0 1 3 3v1",
  "Parent–Student Connections": "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8m9-5v6m-3-3h6",
  Questions: "M8 5h12M8 12h12M8 19h12M3 5h.01M3 12h.01M3 19h.01",
  Feedback: "M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z",
  "Registration Codes": "M4 4h16v16H4zM8 8h2v2H8zm6 0h2v2h-2zm-6 6h2v2H8zm6 0h2v2h-2z",
  "Activity History": "M4 19V5m0 14h16M8 15l3-4 3 2 5-7",
  "Question Bank": "M4 4h16v16H4zM8 8h8m-8 4h8m-8 4h5",
  Analytics: "M4 19V5m0 14h17M8 16v-4m4 4V7m4 9v-6m4 6V4",
  "Student connections": "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8m9-5v6m-3-3h6",
  "Learning overview": "M3 3v18h18M7 14l4-4 3 3 6-7",
  "Learning goals": "M12 3v18m-9-9h18m-3-6-6 6 6 6",
};
function NavIcon({ label }) {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={navIconPaths[label] || "M4 4h16v16H4z"} /></svg>;
}
const studentNav = [
  ["/dashboard", "Overview", "⌂"],
  ["/classrooms", "Classrooms", "▦"],
  ["/assignments", "Assignments", "▣"],
  ["/goals", "My Goals", "◎"],
  ["/learning-paths", "Learning paths", "◫"],
  ["/ai", "PlavSky AI", "✦"],
  ["/practice", "Practice", "⌁"],
  ["/quizzes", "Quizzes", "✓"],
  ["/progress", "Progress", "◔"],
  ["/history", "History", "◷"],
];
const roleNav = {
  Teacher: [
    ["/dashboard", "Overview", "⌂"],
    ["/ai", "PlavSky AI", "✦"],
    ["/classrooms", "Classrooms", "▦"],
    ["/question-bank", "Question Bank", "▤"],
    ["/assignments", "Assignments", "▣"],
    ["/teacher-analytics", "Analytics", "◔"],
  ],
  Parent: [
    ["/dashboard", "Overview", "⌂"],
    ["/ai", "PlavSky AI", "✦"],
    ["/parent/connections", "Student connections", "♙"],
    ["/parent/progress", "Learning overview", "◔"],
    ["/parent/assignments", "Assignments", "▣"],
    ["/parent/goals", "Learning goals", "◎"],
  ],
  Admin: [
    ["/dashboard", "Overview", "⌂"],
    ["/admin/accounts", "Accounts", "♙"],
    ["/admin/classrooms", "Classrooms", "▦"],
    ["/admin/connections", "Parent–Student Connections", "↔"],
    ["/admin/questions", "Questions", "✓"],
    ["/admin/assignments", "Assignments", "▣"],
    ["/admin/feedback", "Feedback", "✦"],
    ["/admin/registration-codes", "Registration Codes", "▤"],
    ["/admin/activity", "Activity History", "◷"],
    ["/admin/ai", "PlavSky AI", "✦"],
  ],
};

const knownRoles = ["Student", "Teacher", "Parent", "Admin"];
const studentRoutes = [
  "/goals",
  "/learning-paths",
  "/practice",
  "/quizzes",
  "/progress",
  "/history",
];
const classroomRouteRoles = ["Student", "Teacher"];
const adminRoutes = ["/admin"];
const parentRoutes = ["/parent/connections", "/parent/progress", "/parent/assignments", "/parent/goals"];
const searchLabels = {
  Overview: ["Overview", "Tổng quan"],
  Classrooms: ["Classrooms", "Lớp học"],
  Assignments: ["Assignments", "Bài tập"],
  "My Goals": ["My Goals", "Mục tiêu của tôi"],
  "Learning paths": ["Learning paths", "Lộ trình học"],
  "PlavSky AI": ["PlavSky AI", "Trợ lý AI PlavSky"],
  Practice: ["Practice", "Luyện tập"],
  Quizzes: ["Quizzes", "Bài kiểm tra"],
  Progress: ["Progress", "Tiến độ"],
  History: ["History", "Lịch sử"],
  Accounts: ["Accounts", "Tài khoản"],
  "Parent–Student Connections": ["Parent–Student Connections", "Kết nối phụ huynh – học sinh"],
  Questions: ["Questions", "Câu hỏi"],
  Feedback: ["Feedback", "Phản hồi"],
  "Registration Codes": ["Registration Codes", "Mã đăng ký"],
  "Activity History": ["Activity History", "Lịch sử hoạt động"],
  "Question Bank": ["Question Bank", "Ngân hàng câu hỏi"],
  Analytics: ["Analytics", "Phân tích"],
  "Student connections": ["Student connections", "Kết nối học sinh"],
  "Learning overview": ["Learning overview", "Tổng quan học tập"],
  "Learning goals": ["Learning goals", "Mục tiêu học tập"],
};

export function PublicLayout() {
  const { preferences } = useSettings();
  const vi = preferences.language === "VI";
  return (
    <>
      <header className="public-header">
        <Logo />
        <nav>
          <NavLink to="/">{vi ? "Trang chủ" : "Home"}</NavLink>
          <NavLink to="/about">{vi ? "Giới thiệu" : "About"}</NavLink>
          <NavLink to="/contact">{vi ? "Liên hệ" : "Contact"}</NavLink>
        </nav>
        <div className="header-actions">
          <Link to="/register">{vi ? "Đăng ký" : "Sign up"}</Link>
          <Link className="button primary small public-primary-cta" to="/login">
            {vi ? "Bắt đầu học" : "Start learning"}
          </Link>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <GlobalFeedback />
      <footer>
        <Logo tone="white" />
        <p>{vi ? "Nền tảng lập trình được thiết kế để người học chủ động phát triển." : "Thoughtful programming foundations for independent learners."}</p>
        <span>© 2026 PlavSky</span>
      </footer>
    </>
  );
}
export function AppLayout() {
  const { state, persistenceStatus, persistenceError, retryWorkspaceLoad, logout } = useDemo();
  const { goals = [] } = useGoals();
  const { signOut } = useAuth();
  const { t } = useSettings();
  const uiText = useUiText();
  const location = useLocation();
  const navigate = useNavigate();
  const role = state.profile.role || "Student";
  const topbarToolsRef = useRef(null);
  const workspaceSearchRef = useRef(null);
  const handledNotificationNonce = useRef(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const focusMode =
    /^\/learning-paths\/[^/]+\/lessons\/[^/]+\/?$/.test(location.pathname) ||
    /^\/quizzes\/[^/]+\/?$/.test(location.pathname);
  const [collapsed, setCollapsed] = useState(focusMode);
  useEffect(() => {
    setCollapsed(focusMode);
  }, [focusMode, location.pathname]);
  useEffect(() => {
    const targetId = location.state?.notificationTargetId;
    const nonce = location.state?.notificationNonce;
    if (!targetId || !nonce || handledNotificationNonce.current === nonce) return;
    handledNotificationNonce.current = nonce;
    let attempts = 0;
    let frame;
    const findTarget = () => {
      const target = document.getElementById(String(targetId)) ||
        [...document.querySelectorAll("[data-notification-target]")].find((element) => element.dataset.notificationTarget === String(targetId));
      if (!target && attempts++ < 12) { frame = window.requestAnimationFrame(findTarget); return; }
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.remove("notification-target-highlight");
      void target.offsetWidth;
      target.classList.add("notification-target-highlight");
      window.setTimeout(() => target.classList.remove("notification-target-highlight"), 3000);
    };
    frame = window.requestAnimationFrame(findTarget);
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, location.state]);
  useEffect(() => {
    const closePopovers = (event) => {
      if (event.key === "Escape") {
        setAiOpen(false);
        setFeedbackOpen(false);
      }
    };
    const closeOnOutsideClick = (event) => {
      if (
        topbarToolsRef.current?.contains(event.target) &&
        !event.target.closest(".plavsky-ai-widget, .global-feedback")
      ) {
        setAiOpen(false);
        setFeedbackOpen(false);
      } else if (!topbarToolsRef.current?.contains(event.target)) {
        setAiOpen(false);
        setFeedbackOpen(false);
      }
    };
    document.addEventListener("keydown", closePopovers);
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      document.removeEventListener("keydown", closePopovers);
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, []);
  useEffect(() => {
    const handleSearchShortcut = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") setSearchOpen(false);
    };
    const closeSearchOutside = (event) => {
      const target = event.target;
      if (!(target instanceof Element) || !target.closest(".workspace-search"))
        setSearchOpen(false);
    };
    document.addEventListener("keydown", handleSearchShortcut);
    document.addEventListener("pointerdown", closeSearchOutside, true);
    return () => {
      document.removeEventListener("keydown", handleSearchShortcut);
      document.removeEventListener("pointerdown", closeSearchOutside, true);
    };
  }, []);
  useEffect(() => {
    if (searchOpen) workspaceSearchRef.current?.focus();
  }, [searchOpen]);
  const appNav = role === "Student" ? studentNav : roleNav[role] || [];
  const searchCategories = {
    pages: uiText("Pages & navigation", "Trang & điều hướng"),
    learning: uiText("Learning paths & lessons", "Lộ trình & bài học"),
    practice: uiText("Quizzes & practice", "Bài kiểm tra & luyện tập"),
    assignments: uiText("Assignments", "Bài tập"),
    classrooms: uiText("Classrooms", "Lớp học"),
    role: role === "Student" ? uiText("Goals", "Mục tiêu") : role === "Teacher" ? uiText("Question bank & students", "Ngân hàng câu hỏi & học sinh") : role === "Parent" ? uiText("Linked children", "Con đã liên kết") : uiText("Management", "Quản lý"),
  };
  const makeSearchItem = (category, title, to, metadata = "", aliases = "") => ({
    id: `${category}:${to}:${title}`, category, title, to, metadata,
    searchText: `${title} ${metadata} ${aliases}`.toLocaleLowerCase(),
  });
  const searchGroups = {
    pages: [
      ...appNav.map(([to, label]) => {
        const [english, vietnamese] = searchLabels[label] || [label, label];
        return makeSearchItem("pages", uiText(english, vietnamese), to, "", `${english} ${vietnamese}`);
      }),
      makeSearchItem("pages", uiText("Settings", "Cài đặt"), "/profile", "", "profile preferences"),
    ],
    learning: role === "Student" ? paths.flatMap((path) => [
      makeSearchItem("learning", path.title, `/learning-paths/${path.id}`, path.domain, `${path.level} ${path.description}`),
      ...path.lessons.map((lesson) => makeSearchItem("learning", lesson.title, `/learning-paths/${path.id}/lessons/${lesson.id}`, path.title, `${path.domain} ${lesson.content}`)),
    ]) : [],
    practice: role === "Student" ? [
      ...quizzes.map((quiz) => makeSearchItem("practice", quiz.title, `/quizzes/${quiz.id}`, `${quiz.questions.length} ${uiText("questions", "câu hỏi")}`, quiz.pathId)),
      ...practiceQuestions.slice(0, 30).map((question, index) => makeSearchItem("practice", question.topic || question.title || question.question || `${uiText("Practice topic", "Chủ đề luyện tập")} ${index + 1}`, "/practice", question.category || "", question.question || "")),
    ] : [],
    assignments: (state.assignments || []).filter((item) => role === "Admin" || (role === "Teacher" ? item.teacherEmail === state.profile.email : role === "Student" ? item.status === "published" : false)).map((item) => makeSearchItem("assignments", item.title, role === "Admin" ? "/admin/assignments" : role === "Teacher" ? `/assignments/${item.id}/submissions` : `/assignments/${item.id}`, `${item.className || state.classrooms?.find((room) => room.id === item.classId)?.name || ""} · ${item.status || ""}`, item.description || "")),
    classrooms: (state.classrooms || []).filter((room) => role === "Admin" || role === "Teacher" ? role === "Admin" || room.teacherEmail === state.profile.email : role === "Student" ? (room.members || []).includes(state.profile.email) : false).map((room) => makeSearchItem("classrooms", room.name, role === "Admin" ? "/admin/classrooms" : "/classrooms", `${uiText("Code", "Mã")}: ${room.code || ""} · ${room.status || ""}`, room.code || "")),
    role: role === "Student" ? goals.map((goal) => makeSearchItem("role", goal.title, "/goals", goal.type || "", goal.description || ""))
      : role === "Teacher" ? [
        ...(state.questionBank || []).filter((question) => !question.archived).map((question) => makeSearchItem("role", question.title || question.question, "/question-bank", question.topic || question.type || "", question.question || "")),
        ...(state.accounts || []).filter((account) => account.role === "Student" && account.status !== "disabled").map((account) => makeSearchItem("role", account.name || account.profile?.name || account.email, "/teacher-analytics", account.profile?.studentId || account.email, "student learner")),
      ] : role === "Parent" ? (state.parentStudentConnections || []).filter((connection) => connection.parentEmail === state.profile.email?.toLowerCase() && connection.status === "approved").map((connection) => {
        const child = (state.accounts || []).find((account) => account.email === connection.studentEmail);
        return child && makeSearchItem("role", child.name || child.profile?.name || child.email, "/parent/progress", child.profile?.studentId || child.email, "student child");
      }).filter(Boolean) : [
        ...(state.accounts || []).map((account) => makeSearchItem("role", account.name || account.profile?.name || account.email, "/admin/accounts", account.role || "", account.email)),
        ...(state.parentStudentConnections || []).map((connection) => makeSearchItem("role", `${connection.parentEmail} ↔ ${connection.studentEmail}`, "/admin/connections", connection.status || "", "connection")),
        ...(state.feedback || []).map((item) => makeSearchItem("role", item.subject || item.title || "Feedback", "/admin/feedback", item.status || "", item.message || "")),
      ],
  };
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const filteredSearchGroups = Object.entries(searchGroups).map(([category, items]) => ({
    category,
    items: (items || []).filter((item) => item.searchText.includes(normalizedQuery)).slice(0, 5),
  })).filter((group) => group.items.length);
  const filteredSearchItems = filteredSearchGroups.flatMap((group) => group.items);
  const activeItem = filteredSearchItems[Math.min(activeSearchIndex, Math.max(0, filteredSearchItems.length - 1))];
  useEffect(() => { setActiveSearchIndex(0); }, [searchQuery, role]);
  const roleHome = { Student: "/dashboard", Teacher: "/dashboard", Parent: "/dashboard", Admin: "/dashboard" }[role] || "/dashboard";
  const studentOnlyRoute = studentRoutes.some(
    (route) =>
      location.pathname === route || location.pathname.startsWith(`${route}/`),
  );
  const classroomRoute =
    location.pathname === "/classrooms" ||
    location.pathname.startsWith("/classrooms/");
  const questionBankRoute =
    location.pathname === "/question-bank" ||
    location.pathname.startsWith("/question-bank/");
  const teacherAnalyticsRoute =
    location.pathname === "/teacher-analytics" ||
    location.pathname.startsWith("/teacher-analytics/");
  const assignmentsRoute =
    location.pathname === "/assignments" ||
    location.pathname.startsWith("/assignments/");
  const teacherSubmissionRoute =
    /^\/assignments\/[^/]+\/submissions$/.test(location.pathname);
  const parentOnlyRoute = parentRoutes.includes(location.pathname);
  const adminOnlyRoute = adminRoutes.some(
    (route) =>
      location.pathname === route || location.pathname.startsWith(`${route}/`),
  );
  const registrationCodesRoute = location.pathname === "/admin/registration-codes";
  if (persistenceStatus === "initializing" && !registrationCodesRoute)
    return <main className="app-main">{uiText("Loading your workspace…", "Đang tải không gian làm việc…")}</main>;
  if (persistenceStatus === "blocked") {
    const authRequired = persistenceError?.code === "AUTH_REQUIRED";
    return <main className="app-main" role="alert"><section className="card" style={{ maxWidth: 680, margin: "48px auto", padding: 24 }}><h1>{authRequired ? uiText("Sign in again to continue", "Đăng nhập lại để tiếp tục") : uiText("Workspace data unavailable", "Không thể tải dữ liệu không gian làm việc")}</h1><p>{persistenceError?.message || uiText("Your workspace could not be loaded. Please retry.", "Không thể tải không gian làm việc. Vui lòng thử lại.")}</p><button className="button primary" type="button" onClick={authRequired ? signOut : retryWorkspaceLoad}>{authRequired ? uiText("Sign in again", "Đăng nhập lại") : uiText("Retry", "Thử lại")}</button></section></main>;
  }
  if (!state.authenticated) return <Navigate to="/login" replace />;
  if (!knownRoles.includes(role)) return <Navigate to="/login" replace />;
  if (role !== "Student" && studentOnlyRoute)
    return <Navigate to="/dashboard" replace />;
  if (classroomRoute && !classroomRouteRoles.includes(role))
    return <Navigate to="/dashboard" replace />;
  if (questionBankRoute && role !== "Teacher")
    return <Navigate to="/dashboard" replace />;
  if (teacherAnalyticsRoute && role !== "Teacher")
    return <Navigate to="/dashboard" replace />;
  if (
    assignmentsRoute &&
    (teacherSubmissionRoute
      ? role !== "Teacher"
      : location.pathname === "/assignments"
        ? !["Student", "Teacher"].includes(role)
        : role !== "Student")
  )
    return <Navigate to="/dashboard" replace />;
  if (parentOnlyRoute && role !== "Parent") return <Navigate to="/dashboard" replace />;
  if (adminOnlyRoute && role !== "Admin")
    return <Navigate to="/dashboard" replace />;

  const initials = state.profile.name
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("");
  const handleLogout = async () => {
    try { await signOut(); } catch { /* Clear the local workspace even if the provider is unreachable. */ }
    logout();
    navigate("/login", { replace: true });
  };
  return (
    <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      <aside className="sidebar">
        <div className="sidebar-header">
          <Logo variant={collapsed ? "icon" : "full"} to={roleHome} />
          <button
            className="sidebar-toggle"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-pressed={collapsed}
          >
            {collapsed ? "›" : "‹"}
          </button>
        </div>
        <p className="sidebar-label">
          {t(`${role.toLowerCase()}Workspace`)}
        </p>
        <nav>
          {appNav.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/dashboard"}
              className={({ isActive }) => isActive ? "active" : ""}
              aria-label={t(navTranslationKeys[label] || label)}
              data-label={label}
            >
              <i><NavIcon label={label} /></i>
              <span>{t(navTranslationKeys[label] || label)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-bottom">
          <div className="settings-profile-card">
            <NavLink to="/profile" aria-label={state.profile.name} data-label={state.profile.name}>
              <span className="avatar">{initials}</span>
              <span><b>{state.profile.name}</b><small>{role} · {IS_AWS_MODE ? uiText("AWS account", "Tài khoản AWS") : t("demoAccount")}</small></span>
            </NavLink>
            <button type="button" className="settings-profile-trigger" onClick={() => setSettingsOpen(true)} aria-label={t("settings")} title={t("settings")}>⚙</button>
          </div>
        </div>
      </aside>
      <div className="app-content">
        <header className="topbar">
          <div className="mobile-brand">
            <Logo variant="compact" to={roleHome} />
          </div>
          <span className="demo-chip">● {IS_AWS_MODE ? uiText("AWS workspace", "Không gian AWS") : t("demoWorkspace")}</span>
          <div className={`workspace-search ${searchOpen ? "is-open" : ""}`} onClick={() => setSearchOpen(true)}>
            <span aria-hidden="true" className="workspace-search-icon">⌕</span>
            <input
              ref={workspaceSearchRef}
              type="search"
              value={searchQuery}
              role="combobox"
              aria-autocomplete="list"
              aria-label={uiText("Search workspace", "Tìm kiếm không gian làm việc")}
              aria-expanded={searchOpen}
              aria-controls="workspace-search-results"
              aria-activedescendant={searchOpen && activeItem ? `workspace-search-option-${activeSearchIndex}` : undefined}
              placeholder={uiText("Quick Search…", "Tìm nhanh…")}
              onFocus={() => setSearchOpen(true)}
              onChange={(event) => { setSearchQuery(event.target.value); setSearchOpen(true); }}
              onKeyDown={(event) => {
                if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setSearchOpen(false); setActiveSearchIndex(0); }
                else if (event.key === "ArrowDown" && filteredSearchItems.length) { event.preventDefault(); setActiveSearchIndex((index) => (index + 1) % filteredSearchItems.length); }
                else if (event.key === "ArrowUp" && filteredSearchItems.length) { event.preventDefault(); setActiveSearchIndex((index) => (index - 1 + filteredSearchItems.length) % filteredSearchItems.length); }
                else if (event.key === "Enter" && activeItem) { event.preventDefault(); navigate(activeItem.to); setSearchOpen(false); setSearchQuery(""); setActiveSearchIndex(0); }
              }}
            />
            <kbd aria-hidden="true">⌘ / Ctrl K</kbd>
            <div className="workspace-search-results" id="workspace-search-results" role="listbox" aria-label={uiText("Global content search results", "Kết quả tìm kiếm nội dung toàn hệ thống")} hidden={!searchOpen}>
                {searchOpen && (filteredSearchItems.length ? <>
                  {filteredSearchGroups.map((group) => <section className="workspace-search-group" role="group" aria-label={searchCategories[group.category]} key={group.category}>
                    <h3>{searchCategories[group.category]}</h3>
                    {group.items.map((item) => {
                      const index = filteredSearchItems.findIndex((result) => result.id === item.id);
                      return <button id={`workspace-search-option-${index}`} key={item.id} type="button" role="option" aria-selected={index === activeSearchIndex} className={index === activeSearchIndex ? "is-active" : ""} onMouseEnter={() => setActiveSearchIndex(index)} onClick={(event) => { event.stopPropagation(); navigate(item.to); setSearchOpen(false); setSearchQuery(""); setActiveSearchIndex(0); }}>
                        <span className="workspace-search-result-copy"><b>{item.title}</b>{item.metadata && <small>{item.metadata}</small>}</span><span aria-hidden="true">↗</span>
                      </button>;
                    })}
                  </section>)}
                </> : <p>{uiText("No matching content found", "Không tìm thấy nội dung phù hợp")}</p>)}
            </div>
          </div>
          <div className="topbar-tools" ref={topbarToolsRef}>
            <NotificationBell userEmail={state.profile.email} role={role} />
            {role === "Student" && (
              <PlavSkyAIWidget
                open={aiOpen}
                onOpenChange={(nextOpen) => {
                  setAiOpen(nextOpen);
                  if (nextOpen) setFeedbackOpen(false);
                }}
              />
            )}
            <GlobalFeedback
              open={feedbackOpen}
              onOpenChange={(nextOpen) => {
                setFeedbackOpen(nextOpen);
                if (nextOpen) setAiOpen(false);
              }}
            />
            <div className="settings-top-profile">
              <NavLink className="top-profile" to="/profile" aria-label={state.profile.name}><span className="avatar">{initials}</span>{state.profile.name}</NavLink>
              <button className="settings-top-trigger" type="button" onClick={() => setSettingsOpen(true)} aria-label={t("settings")} title={t("settings")}>⚙</button>
            </div>
          </div>
        </header>
        <main className="app-main">
          <WorkspaceErrorBoundary resetKey={location.pathname}>
            <Outlet />
          </WorkspaceErrorBoundary>
        </main>
        <nav className="mobile-nav">
          {appNav.slice(0, role === "Parent" ? 6 : 5).map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/dashboard"} className={({ isActive }) => isActive ? "active" : ""}>
              <i><NavIcon label={label} /></i>
              <span>{t(navTranslationKeys[label] || label)}</span>
            </NavLink>
          ))}
          <button type="button" onClick={handleLogout} aria-label="Log out">
            <i aria-hidden="true">↪</i>
            <span>{t("logout")}</span>
          </button>
        </nav>
      </div>
      <SettingsDrawer open={settingsOpen} onClose={closeSettings} />
    </div>
  );
}
export function AuthLayout({ children, title, subtitle }) {
  const { preferences } = useSettings();
  const vi = preferences.language === "VI";
  return (
    <div className="auth-page">
      <Logo className="auth-logo" />
      <div className="auth-panel">
        <div className="auth-copy">
          <Logo tone="auto" className="auth-lockup" />
          <span className="eyebrow">PLAVSKY</span>
          <h1>
            {vi ? "Học tập rõ ràng." : "Learn with clarity."}
            <br />
            {vi ? "Tự tin xây dựng." : "Build with confidence."}
          </h1>
          <p>
            {vi
              ? "Khám phá không gian học tập thực tiễn, giúp bạn tiến bộ đều đặn theo nhịp độ của riêng mình."
              : "Explore a practical learning space built for steady, self-directed progress."}
          </p>
          <div className="orb" />
        </div>
        <div className="auth-form">
          <Link className="back-link" to="/">
            {vi ? "← Về trang chủ" : "← Back to home"}
          </Link>
          <h2>{title}</h2>
          <p>{subtitle}</p>
          {children}
        </div>
      </div>
      <GlobalFeedback />
    </div>
  );
}
