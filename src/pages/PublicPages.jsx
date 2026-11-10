import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Card, ProgressBar, Badge } from "../components/UI";
import { paths, pathIcon } from "../data/learningData";
import { AuthLayout } from "../layouts/Layouts";
import {
  getStoredAccounts,
  saveAccountSnapshot,
  snapshotAccount,
  useDemo,
  pathPercent,
} from "../context/DemoContext";
const ACCOUNT_ROLES = ["Student", "Teacher", "Parent", "Admin"];
const REGISTERABLE_ROLES = ["Student", "Teacher", "Parent"];

export function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow">A CALMER WAY TO LEARN CODE</span>
          <h1>
            Find your flow.
            <br />
            <em>Build what’s next.</em>
          </h1>
          <p>
            PlavSky gives early-stage developers a focused path from first
            concepts to real confidence.
          </p>
          <div className="hero-actions">
            <Button to="/register">
              Start learning <span>→</span>
            </Button>
            <Button to="/learning-paths" variant="secondary">
              Explore paths
            </Button>
          </div>
          <div className="trust">
            <span>▣ Guided lessons</span>
            <span>◎ Active practice</span>
            <span>↗ Your pace</span>
          </div>
        </div>
        <div className="hero-visual">
          <div className="dashboard-preview">
            <div className="preview-nav">
              <b>⌁ PlavSky</b>
              <span>⌂</span>
              <span>◫</span>
              <span>◔</span>
            </div>
            <div className="preview-body">
              <p>GOOD MORNING, ALEX</p>
              <h3>Keep your momentum.</h3>
              <div className="preview-course">
                <i>JS</i>
                <div>
                  <b>JavaScript Fundamentals</b>
                  <ProgressBar value={50} />
                  <small>2 of 4 lessons completed</small>
                </div>
                <span>→</span>
              </div>
              <div className="preview-stats">
                <div>
                  <b>75</b>
                  <small>XP earned</small>
                </div>
                <div>
                  <b>2</b>
                  <small>Lessons done</small>
                </div>
              </div>
            </div>
          </div>
          <span className="float-card">
            ✦ <b>On a roll</b>
            <small>2-day learning rhythm</small>
          </span>
        </div>
      </section>
      <section className="section">
        <div className="section-head">
          <div>
            <span className="eyebrow">START WITH THE FOUNDATIONS</span>
            <h2>Paths with a clear next step.</h2>
          </div>
          <Link to="/learning-paths">View all paths →</Link>
        </div>
        <div className="path-grid">
          {paths.map((p) => (
            <PathCard key={p.id} path={p} />
          ))}
        </div>
      </section>
      <section className="benefits">
        <div>
          <span className="eyebrow">DESIGNED FOR FOCUS</span>
          <h2>Less noise. More meaningful progress.</h2>
        </div>
        <div className="benefit-grid">
          <article>
            <span>01</span>
            <h3>Structured momentum</h3>
            <p>
              Each lesson builds naturally on the last, so you can stay oriented
              as you grow.
            </p>
          </article>
          <article>
            <span>02</span>
            <h3>Practice as you go</h3>
            <p>
              Short checks and focused questions help turn ideas into durable
              understanding.
            </p>
          </article>
          <article>
            <span>03</span>
            <h3>Visible progress</h3>
            <p>
              See what you have learned and where to focus without turning
              progress into pressure.
            </p>
          </article>
        </div>
      </section>
      <section className="how section">
        <span className="eyebrow">HOW IT WORKS</span>
        <h2>A simple rhythm for learning.</h2>
        <div>
          <article>
            <b>1</b>
            <h3>Choose a path</h3>
            <p>Pick a foundation that matches your next goal.</p>
          </article>
          <article>
            <b>2</b>
            <h3>Learn in small steps</h3>
            <p>Read, try, and check your understanding.</p>
          </article>
          <article>
            <b>3</b>
            <h3>Keep building</h3>
            <p>Track your progress and return when you are ready.</p>
          </article>
        </div>
      </section>
    </>
  );
}
export function PathCard({ path }) {
  const { state } = useDemo();
  const pct = pathPercent(state, path);
  return (
    <Card className="path-card">
      <div className="path-icon" style={{ background: path.color }}>
        {pathIcon(path.id)}
      </div>
      <div>
        <Badge>{path.level}</Badge>
        <h3>{path.title}</h3>
        <p>{path.description}</p>
      </div>
      <div className="card-meta">
        <span>{path.lessons.length} lessons</span>
        <span>{path.duration}</span>
      </div>
      {pct > 0 && <ProgressBar value={pct} label="Your progress" />}
      <Link to={`/learning-paths/${path.id}`}>
        Explore path <span>→</span>
      </Link>
    </Card>
  );
}
export function About() {
  return (
    <div className="narrow-page">
      <span className="eyebrow">ABOUT PLAVSKY</span>
      <h1>Learning code should feel open, not overwhelming.</h1>
      <p className="lead">
        PlavSky is a focused learning environment for people building their
        programming foundations—one useful idea at a time.
      </p>
      <div className="about-grid">
        <Card>
          <span className="icon-box">↗</span>
          <h2>Our mission</h2>
          <p>
            Make the early stages of coding more navigable with clear structure,
            relevant practice, and a pace learners can own.
          </p>
        </Card>
        <Card>
          <span className="icon-box">⌁</span>
          <h2>Our philosophy</h2>
          <p>
            Understand before you memorize. Practice before you move on. Small,
            consistent steps compound into real capability.
          </p>
        </Card>
        <Card>
          <span className="icon-box">◎</span>
          <h2>The product</h2>
          <p>
            Guided paths, approachable explanations, knowledge checks, and a
            private view of your own learning progress.
          </p>
        </Card>
      </div>
      <section className="quote">
        <p>
          “A learning space should leave you with more clarity than when you
          arrived.”
        </p>
        <span>The PlavSky approach</span>
      </section>
    </div>
  );
}
export function Contact() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const submit = (e) => {
    e.preventDefault();
    if (Object.values(form).some((v) => !v.trim()) || !form.email.includes("@"))
      return setError("Please complete each field with a valid email address.");
    setError("");
    setSent(true);
  };
  return (
    <div className="contact-page">
      <div>
        <span className="eyebrow">GET IN TOUCH</span>
        <h1>Questions, ideas, or feedback?</h1>
        <p>
          We would love to hear what would make learning feel clearer. This is a
          demo form—messages are not delivered to a server.
        </p>
        <div className="contact-note">
          ✦{" "}
          <span>
            <b>Prototype note</b>
            <br />
            Your submitted message stays in this browser session only.
          </span>
        </div>
      </div>
      <Card>
        {sent ? (
          <div className="success-state">
            <span>✓</span>
            <h2>Message prepared</h2>
            <p>
              Thanks for sharing your thoughts. In this demo, nothing was sent.
            </p>
            <Button onClick={() => setSent(false)} variant="secondary">
              Send another
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <label>
              Name
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
            <label>
              Subject
              <input
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              />
            </label>
            <label>
              Message
              <textarea
                rows="5"
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
              />
            </label>
            {error && <p className="form-error">{error}</p>}
            <Button type="submit">Prepare message →</Button>
          </form>
        )}
      </Card>
    </div>
  );
}
function AuthForm({ register = false }) {
  const nav = useNavigate();
  const {
    state,
    setState,
    persistenceStatus,
    registerTeacherAccount,
  } = useDemo();
  const [data, setData] = useState({
    name: "",
    email: "",
    password: "",
    confirm: "",
    role: "Student",
    enrollmentYear: String(new Date().getFullYear()),
    learningFocus: "",
    organization: "",
    registrationCode: "",
    learnerEmail: "",
    relationship: "",
  });
  const [error, setError] = useState("");
  const submit = (e) => {
    e.preventDefault();
    setError("");
    if (persistenceStatus !== "ready") {
      return setError("Your demo profile is still loading. Please try again.");
    }
    if (
      (register && !data.name.trim()) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim()) ||
      data.password.length < 4 ||
      (register && data.password !== data.confirm) ||
      (register && !REGISTERABLE_ROLES.includes(data.role)) ||
      (register &&
        data.role === "Student" &&
        (!data.learningFocus ||
          !/^\d{4}$/.test(data.enrollmentYear) ||
          Number(data.enrollmentYear) < 1900 ||
          Number(data.enrollmentYear) > new Date().getFullYear())) ||
      (register &&
        data.role === "Teacher" &&
        (!data.organization.trim() || !data.registrationCode.trim())) ||
      (register &&
        data.role === "Parent" &&
        (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.learnerEmail.trim()) ||
          !data.relationship))
    )
      return setError(
        register
          ? "Complete the required fields with valid email addresses, a 4-character password, and matching confirmation."
          : "Enter a valid email and a password of at least 4 characters.",
      );

    const email = data.email.trim().toLowerCase();
    const accounts = getStoredAccounts(state);
    if (!register) {
      const account = accounts.find((item) => item.email === email);
      if (!account)
        return setError("No demo account was found for this email address.");
      if (account.role !== data.role)
        return setError(
          `This account is registered as ${account.role}. Select ${account.role} to sign in.`,
        );
      if (account.status === "suspended")
        return setError("This demo account is suspended. Contact an Admin.");

      setState((current) => {
        const latestAccounts = getStoredAccounts(current);
        const currentAccount = snapshotAccount(current);
        return {
          ...current,
          accounts: saveAccountSnapshot(latestAccounts, currentAccount),
          profile: account.profile,
          accountStatus: account.status || "active",
          registeredAt: account.registeredAt || null,
          progress: account.progress,
          xp: account.xp,
          history: account.history,
          quizResults: account.quizResults,
          preferences: account.preferences,
          authenticated: true,
        };
      });
      nav("/dashboard");
      return;
    }

    if (accounts.some((account) => account.email === email))
      return setError(
        "An account already uses this email. Sign in with its registered role instead.",
      );

    if (data.role === "Teacher") {
      const result = registerTeacherAccount(
        {
          name: data.name.trim(),
          email,
          organization: data.organization.trim(),
        },
        data.registrationCode,
      );
      if (result.error) return setError(result.error);
      nav("/dashboard");
      return;
    }

    const sequence = Math.max(
      Number.isSafeInteger(state.studentSequence) ? state.studentSequence : 0,
      ...accounts.map((account) => {
        const match = /^PPSE\d{2}(\d{4})$/.exec(
          account.profile.studentId || "",
        );
        return match ? Number(match[1]) : 0;
      }),
    );
    if (data.role === "Student" && sequence >= 9999)
      return setError("This demo has reached its local Student ID limit.");

    const roleDetails =
      data.role === "Student"
        ? {
            enrollmentYear: data.enrollmentYear,
            learningFocus: data.learningFocus,
            studentId: `PPSE${data.enrollmentYear.slice(-2)}${String(sequence + 1).padStart(4, "0")}`,
          }
        : data.role === "Teacher"
          ? { organization: data.organization.trim() }
          : {
              learnerEmail: data.learnerEmail.trim(),
              relationship: data.relationship,
            };
    const profile = {
      name: data.name.trim(),
      email,
      role: data.role,
      ...roleDetails,
    };
    const accountState = {
      profile,
      accountStatus: "active",
      registeredAt: new Date().toISOString(),
      progress: {},
      xp: 0,
      history: [],
      quizResults: {},
      preferences: { compact: false, reminders: true },
    };
    const account = snapshotAccount(accountState);
    setState((current) => ({
      ...current,
      ...(data.role === "Student" ? { studentSequence: sequence + 1 } : {}),
      profile,
      progress: {},
      xp: 0,
      history: [],
      quizResults: {},
      preferences: accountState.preferences,
      authenticated: true,
      accounts: saveAccountSnapshot(getStoredAccounts(current), account),
    }));
    nav("/dashboard");
  };
  return (
    <AuthLayout
      title={register ? "Create your demo profile" : "Welcome back"}
      subtitle={
        register
          ? "Your details stay in this browser; no real account is created."
          : "Sign-in is simulated for this frontend prototype."
      }
    >
      <form onSubmit={submit} noValidate>
        {!register && (
          <label>
            Account role
            <select
              value={data.role}
              onChange={(e) => setData({ ...data, role: e.target.value })}
            >
              {ACCOUNT_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </label>
        )}
        {register && (
          <label>
            Name
            <input
              autoComplete="name"
              value={data.name}
              onChange={(e) => setData({ ...data, name: e.target.value })}
            />
          </label>
        )}
        {register && (
          <label>
            Account role
            <select
              value={data.role}
              onChange={(e) =>
                setData({ ...data, role: e.target.value })
              }
            >
              {REGISTERABLE_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </label>
        )}
        {register && data.role === "Student" && (
          <>
            <label>
              Enrollment year
              <input
                type="number"
                min="1900"
                max={new Date().getFullYear()}
                step="1"
                value={data.enrollmentYear}
                onChange={(e) =>
                  setData({ ...data, enrollmentYear: e.target.value })
                }
              />
            </label>
            <label>
              Learning focus
              <select
                value={data.learningFocus}
                onChange={(e) =>
                  setData({ ...data, learningFocus: e.target.value })
                }
              >
                <option value="">Choose a learning focus</option>
                <option value="Web development">Web development</option>
                <option value="Programming fundamentals">
                  Programming fundamentals
                </option>
                <option value="Command line">Command line</option>
              </select>
            </label>
          </>
        )}
        {register && data.role === "Teacher" && (
          <>
            <label>
              School or organization
              <input
                autoComplete="organization"
                value={data.organization}
                onChange={(e) =>
                  setData({ ...data, organization: e.target.value })
                }
              />
            </label>
            <label>
              Admin-issued Teacher Registration Code
              <input
                autoComplete="off"
                value={data.registrationCode}
                onChange={(e) =>
                  setData({ ...data, registrationCode: e.target.value })
                }
              />
            </label>
            <p className="registration-note">
              Enter an active code created in the Admin demo workspace. Codes
              are stored in this browser and are not secure authorization.
            </p>
          </>
        )}
        {register && data.role === "Parent" && (
          <>
            <label>
              Learner email
              <input
                type="email"
                autoComplete="off"
                value={data.learnerEmail}
                onChange={(e) =>
                  setData({ ...data, learnerEmail: e.target.value })
                }
              />
            </label>
            <label>
              Relationship to learner
              <select
                value={data.relationship}
                onChange={(e) =>
                  setData({ ...data, relationship: e.target.value })
                }
              >
                <option value="">Choose a relationship</option>
                <option value="Parent">Parent</option>
                <option value="Guardian">Guardian</option>
              </select>
            </label>
          </>
        )}
        <label>
          Email
          <input
            type="email"
            autoComplete="email"
            value={data.email}
            onChange={(e) => setData({ ...data, email: e.target.value })}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            value={data.password}
            onChange={(e) => setData({ ...data, password: e.target.value })}
          />
        </label>
        {register && (
          <label>
            Confirm password
            <input
              type="password"
              autoComplete="new-password"
              value={data.confirm}
              onChange={(e) => setData({ ...data, confirm: e.target.value })}
            />
          </label>
        )}
        {register && (
          <p className="registration-note">
            This demo stores profile details in this browser. Roles are
            informational and do not provide secure access control.
          </p>
        )}
        {error && <p className="form-error">{error}</p>}
        <Button type="submit" className="full">
          {register ? "Create demo profile" : "Sign in to demo"} →
        </Button>
        <div className="auth-google">
          <div className="auth-divider">or</div>
          <button type="button" className="google-button" disabled>
            <span aria-hidden="true">G</span>
            {register ? "Sign up with Google" : "Continue with Google"}
          </button>
          <small>Google OAuth is not configured in this demo.</small>
        </div>
        <p className="form-foot">
          {register ? "Already exploring? " : "New to PlavSky? "}
          <Link to={register ? "/login" : "/register"}>
            {register ? "Sign in" : "Create a demo profile"}
          </Link>
        </p>
        {!register && (
          <p className="form-foot">
            First-time demo setup? <Link to="/admin-bootstrap">Initialize Demo Admin</Link>
          </p>
        )}
      </form>
    </AuthLayout>
  );
}
export const Login = () => <AuthForm />;
export const Register = () => <AuthForm register />;

export function AdminBootstrap() {
  const navigate = useNavigate();
  const { persistenceStatus, hasDemoAdmin, bootstrapDemoAdmin } = useDemo();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  if (persistenceStatus === "initializing")
    return <AuthLayout title="Demo Admin setup">Loading local demo data…</AuthLayout>;
  if (hasDemoAdmin())
    return (
      <AuthLayout
        title="Demo Admin already initialized"
        subtitle="This browser already has a Demo Admin account. Admin setup is one-time."
      >
        <p className="registration-note">
          This frontend-only setup is not secure identity verification.
        </p>
        <Button to="/login" className="full">Go to Sign In</Button>
      </AuthLayout>
    );
  const submit = (event) => {
    event.preventDefault();
    const result = bootstrapDemoAdmin({ name, email });
    if (result.error) {
      setError(result.error);
      return;
    }
    navigate("/dashboard", { replace: true });
  };
  return (
    <AuthLayout
      title="Initialize Demo Admin"
      subtitle="One-time local setup for this browser. No default credentials or hidden access code are used."
    >
      <p className="registration-note">
        Anyone with access to this local demo before an Admin is initialized can
        perform this setup. Do not use this flow for a production system.
      </p>
      <form onSubmit={submit} noValidate>
        <label>
          Admin name
          <input
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          Admin email
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <Button type="submit" className="full" disabled={!name.trim() || !email.trim()}>
          Initialize Demo Admin
        </Button>
      </form>
    </AuthLayout>
  );
}

export function NotFound() {
  return (
    <div className="not-found">
      <span>404</span>
      <h1>That route drifted out of view.</h1>
      <p>The page you are looking for does not exist in this demo.</p>
      <Button to="/">Return home</Button>
    </div>
  );
}
