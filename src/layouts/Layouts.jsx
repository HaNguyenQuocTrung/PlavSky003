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
import { MejinWidget } from "../components/MejinChat";
import { GlobalFeedback } from "../components/GlobalFeedback";
import { SettingsDrawer } from "../components/SettingsDrawer";
import { useSettings } from "../context/SettingsContext";
import { useAuth } from "../context/AuthContext";
const navTranslationKeys = {
  Overview: "overview", Classrooms: "classrooms", Assignments: "assignments",
  "My Goals": "goals", "Learning paths": "learningPaths", "Mejin AI Tutor": "mejin",
  Practice: "practice", Quizzes: "quizzes", Progress: "progress", History: "history",
  Accounts: "accounts", "Parent–Student Connections": "connections", Questions: "questions",
  Feedback: "feedback", "Registration Codes": "registrationCodes", "Activity History": "activity",
  "Question Bank": "questionBank", Analytics: "analytics", "Student connections": "studentConnections",
  "Learning overview": "learningOverview", "Learning goals": "learningGoals",
};
const studentNav = [
  ["/dashboard", "Overview", "⌂"],
  ["/classrooms", "Classrooms", "▦"],
  ["/assignments", "Assignments", "▣"],
  ["/goals", "My Goals", "◎"],
  ["/learning-paths", "Learning paths", "◫"],
  ["/mejin", "Mejin AI Tutor", "✦"],
  ["/practice", "Practice", "⌁"],
  ["/quizzes", "Quizzes", "✓"],
  ["/progress", "Progress", "◔"],
  ["/history", "History", "◷"],
];
const roleNav = {
  Teacher: [
    ["/dashboard", "Overview", "⌂"],
    ["/mejin", "Mejin AI Tutor", "✦"],
    ["/classrooms", "Classrooms", "▦"],
    ["/question-bank", "Question Bank", "▤"],
    ["/assignments", "Assignments", "▣"],
    ["/teacher-analytics", "Analytics", "◔"],
  ],
  Parent: [
    ["/dashboard", "Overview", "⌂"],
    ["/mejin", "Mejin AI Tutor", "✦"],
    ["/dashboard#children", "Student connections", "♙"],
    ["/dashboard#learning-progress", "Learning overview", "◔"],
    ["/dashboard#parent-assignments", "Assignments", "▣"],
    ["/dashboard#parent-goals", "Learning goals", "◎"],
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

export function PublicLayout() {
  return (
    <>
      <header className="public-header">
        <Logo />
        <nav>
          <NavLink to="/">Home</NavLink>
          <NavLink to="/about">About</NavLink>
          <NavLink to="/contact">Contact</NavLink>
        </nav>
        <div className="header-actions">
          <Link to="/login">Sign in</Link>
          <Link className="button primary small" to="/register">
            Start learning
          </Link>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <GlobalFeedback />
      <footer>
        <Logo tone="white" />
        <p>Thoughtful programming foundations for independent learners.</p>
        <span>© 2026 PlavSky · Frontend demo</span>
      </footer>
    </>
  );
}
export function AppLayout() {
  const { state, persistenceStatus, logout } = useDemo();
  const { signOut } = useAuth();
  const { t } = useSettings();
  const location = useLocation();
  const navigate = useNavigate();
  const role = state.profile.role || "Student";
  const topbarToolsRef = useRef(null);
  const [mejinOpen, setMejinOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const focusMode =
    /^\/learning-paths\/[^/]+\/lessons\/[^/]+\/?$/.test(location.pathname) ||
    /^\/quizzes\/[^/]+\/?$/.test(location.pathname);
  const [collapsed, setCollapsed] = useState(focusMode);
  useEffect(() => {
    setCollapsed(focusMode);
  }, [focusMode, location.pathname]);
  useEffect(() => {
    if (role !== "Parent" || location.pathname !== "/dashboard" || !location.hash) return;
    const target = document.getElementById(location.hash.slice(1));
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [role, location.pathname, location.hash]);
  useEffect(() => {
    const closePopovers = (event) => {
      if (event.key === "Escape") {
        setMejinOpen(false);
        setFeedbackOpen(false);
      }
    };
    const closeOnOutsideClick = (event) => {
      if (
        topbarToolsRef.current?.contains(event.target) &&
        !event.target.closest(".mejin-widget, .global-feedback")
      ) {
        setMejinOpen(false);
        setFeedbackOpen(false);
      } else if (!topbarToolsRef.current?.contains(event.target)) {
        setMejinOpen(false);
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
  const appNav = role === "Student" ? studentNav : roleNav[role] || [];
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
  const adminOnlyRoute = adminRoutes.some(
    (route) =>
      location.pathname === route || location.pathname.startsWith(`${route}/`),
  );
  if (persistenceStatus === "initializing")
    return <main className="app-main">Loading your demo workspace…</main>;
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
          <Logo tone="white" variant={collapsed ? "icon" : "full"} />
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
          {appNav.map(([to, label, icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/dashboard"}
              className={() => {
                const [pathname, hash] = to.split("#");
                return location.pathname === pathname &&
                  (hash
                    ? location.hash === `#${hash}`
                    : !location.hash)
                  ? "active"
                  : "";
              }}
              aria-label={t(navTranslationKeys[label] || label)}
              data-label={label}
              onClick={() => {
                if (role === "Parent" && to.startsWith("/dashboard#")) {
                  const targetId = to.split("#")[1];
                  document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
                }
              }}
            >
              <i>{icon}</i>
              <span>{t(navTranslationKeys[label] || label)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-bottom">
          <div className="settings-profile-card">
            <NavLink to="/profile" aria-label={state.profile.name} data-label={state.profile.name}>
              <span className="avatar">{initials}</span>
              <span><b>{state.profile.name}</b><small>{role} {t("demoAccount")}</small></span>
            </NavLink>
            <button type="button" className="settings-profile-trigger" onClick={() => setSettingsOpen(true)} aria-label={t("settings")} title={t("settings")}>⚙</button>
          </div>
        </div>
      </aside>
      <div className="app-content">
        <header className="topbar">
          <div className="mobile-brand">
            <Logo variant="compact" />
          </div>
          <span className="demo-chip">● {t("demoWorkspace")}</span>
          <div className="topbar-tools" ref={topbarToolsRef}>
            {role === "Student" && (
              <MejinWidget
                open={mejinOpen}
                onOpenChange={(nextOpen) => {
                  setMejinOpen(nextOpen);
                  if (nextOpen) setFeedbackOpen(false);
                }}
              />
            )}
            <GlobalFeedback
              open={feedbackOpen}
              onOpenChange={(nextOpen) => {
                setFeedbackOpen(nextOpen);
                if (nextOpen) setMejinOpen(false);
              }}
            />
            <div className="settings-top-profile">
              <NavLink className="top-profile" to="/profile" aria-label={state.profile.name}><span className="avatar">{initials}</span>{state.profile.name}</NavLink>
              <button className="settings-top-trigger" type="button" onClick={() => setSettingsOpen(true)} aria-label={t("settings")} title={t("settings")}>⚙</button>
            </div>
          </div>
        </header>
        <main className="app-main">
          <Outlet />
        </main>
        <nav className="mobile-nav">
          {appNav.slice(0, 5).map(([to, label, icon]) => (
            <NavLink key={to} to={to} end={to === "/dashboard"}>
              <i>{icon}</i>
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
  return (
    <div className="auth-page">
      <Logo className="auth-logo" />
      <div className="auth-panel">
        <div className="auth-copy">
          <Logo tone="white" className="auth-lockup" />
          <span className="eyebrow">PLAVSKY DEMO</span>
          <h1>
            Learn with clarity.
            <br />
            Build with confidence.
          </h1>
          <p>
            Explore a practical learning space built for steady, self-directed
            progress.
          </p>
          <div className="orb" />
        </div>
        <div className="auth-form">
          <Link className="back-link" to="/">
            ← Back to home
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
