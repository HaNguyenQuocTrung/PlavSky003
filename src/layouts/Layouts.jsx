import { useState } from "react";
import { NavLink, Link, Outlet, useNavigate } from "react-router-dom";
import { Logo } from "../components/BrandLogo";
import { useDemo } from "../context/DemoContext";
import { MejinWidget } from "../components/MejinChat";
const appNav = [
  ["/dashboard", "Overview", "⌂"],
  ["/goals", "My Goals", "◎"],
  ["/learning-paths", "Learning paths", "◫"],
  ["/mejin", "Mejin AI Tutor", "✦"],
  ["/practice", "Practice", "⌁"],
  ["/quizzes", "Quizzes", "✓"],
  ["/progress", "Progress", "◔"],
  ["/history", "History", "◷"],
];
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
      <footer>
        <Logo tone="white" />
        <p>Thoughtful programming foundations for independent learners.</p>
        <span>© 2026 PlavSky · Frontend demo</span>
      </footer>
    </>
  );
}
export function AppLayout() {
  const { state } = useDemo();
  const [collapsed, setCollapsed] = useState(false);
  const initials = state.profile.name
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("");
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
        <p className="sidebar-label">LEARN</p>
        <nav>
          {appNav.map(([to, label, icon]) => (
            <NavLink key={to} to={to} aria-label={label} data-label={label}>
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
              <small>Demo learner</small>
            </span>
          </NavLink>
        </div>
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
            <NavLink key={to} to={to}>
              <i>{icon}</i>
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <MejinWidget />
      </div>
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
    </div>
  );
}
