import { useState } from "react";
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
    ["/classrooms", "Classrooms", "▦"],
    ["/question-bank", "Question Bank", "▤"],
    ["/assignments", "Assignments", "▣"],
    ["/teacher-analytics", "Analytics", "◔"],
  ],
  Parent: [
    ["/dashboard", "Overview", "⌂"],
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
  "/mejin",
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
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const role = state.profile.role || "Student";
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
  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };
  return (
    <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      <aside className="sidebar">
        <Logo tone="white" variant={collapsed ? "icon" : "full"} />
        <button
          className="sidebar-toggle"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-pressed={collapsed}
        >
          {collapsed ? "›" : "‹"}
        </button>
        <p className="sidebar-label">
          {role === "Student" ? "LEARN" : `${role.toUpperCase()} WORKSPACE`}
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
              aria-label={label}
              data-label={label}
            >
              <i>{icon}</i>
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-bottom">
          <NavLink to="/settings" aria-label="Settings" data-label="Settings">
            ⚙ <span>Settings</span>
          </NavLink>
          <NavLink
            to="/profile"
            aria-label="Profile"
            data-label={state.profile.name}
          >
            <span className="avatar">{initials}</span>
            <span>
              <b>{state.profile.name}</b>
              <small>{role} demo account</small>
            </span>
          </NavLink>
        </div>
        <button
          type="button"
          className="sidebar-logout"
          aria-label="Log out"
          data-label="Log out"
          onClick={handleLogout}
        >
          <span aria-hidden="true">↪</span>
          <span>Log out</span>
        </button>
      </aside>
      <div className="app-content">
        <header className="topbar">
          <div className="mobile-brand">
            <Logo variant="compact" />
          </div>
          <span className="demo-chip">● Demo workspace</span>
          <NavLink className="top-profile" to="/profile">
            <span className="avatar">{initials}</span>
            {state.profile.name}
          </NavLink>
        </header>
        <main className="app-main">
          <Outlet />
        </main>
        <nav className="mobile-nav">
          {appNav.slice(0, 5).map(([to, label, icon]) => (
            <NavLink key={to} to={to} end={to === "/dashboard"}>
              <i>{icon}</i>
              <span>{label}</span>
            </NavLink>
          ))}
          <button type="button" onClick={handleLogout} aria-label="Log out">
            <i aria-hidden="true">↪</i>
            <span>Log out</span>
          </button>
        </nav>
        {role === "Student" && <MejinWidget />}
      </div>
      <GlobalFeedback />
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
