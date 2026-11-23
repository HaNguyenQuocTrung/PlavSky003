import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Card, ProgressBar, Badge } from "../components/UI";
import { paths, pathIcon } from "../data/learningData";
import { AuthLayout } from "../layouts/Layouts";
import { useSettings } from "../context/SettingsContext";
import { useAuth } from "../context/AuthContext";
import { CaptchaWidget } from "../components/CaptchaWidget";
import GoogleAuthButton from "../components/GoogleAuthButton";
import { getAuthConfig, loginWithPassword, registerWithPassword, saveAuthSession } from "../services/authApi";
import { createParentConnectionRequest } from "../context/demo/parentDomain";
import { createDemoCredential, createEmailOtp, createLoginLockout, getPasswordRequirements, normalizeEmail, readRememberedEmail, verifyDemoCredential, verifyEmailOtp, writeRememberedEmail } from "../domain/authDomain";
import {
  getStoredAccounts,
  createAccountId,
  saveAccountSnapshot,
  snapshotAccount,
  useDemo,
  pathPercent,
} from "../context/DemoContext";
const REGISTERABLE_ROLES = ["Student", "Teacher", "Parent"];
const AUTHENTICATED_ROLES = ["Student", "Teacher", "Parent", "Admin"];

export function Home() {
  const { preferences } = useSettings();
  const vi = preferences.language === "VI";
  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow">{vi ? "CÁCH HỌC LẬP TRÌNH NHẸ NHÀNG HƠN" : "A CALMER WAY TO LEARN CODE"}</span>
          <h1>
            {vi ? "Tìm nhịp học của bạn." : "Find your flow."}
            <br />
            <em>{vi ? "Tự tin xây dựng điều tiếp theo." : "Build what’s next."}</em>
          </h1>
          <p>
            {vi
              ? "Học nền tảng web, JavaScript, tư duy lập trình và dòng lệnh thông qua bài học rõ ràng, ví dụ có thể chạy và bài tập thực hành."
              : "Learn web fundamentals, JavaScript, programming logic, and the command line through clear lessons, runnable examples, and practice."}
          </p>
          <div className="hero-actions">
            <Button to="/login" className="public-primary-cta">{vi ? "Bắt đầu học" : "Start learning"}</Button>
          </div>
          <div className="trust">
            <span>▣ {vi ? "Bài học có hướng dẫn" : "Guided lessons"}</span>
            <span>◎ {vi ? "Thực hành chủ động" : "Active practice"}</span>
            <span>↗ {vi ? "Theo nhịp độ của bạn" : "Your pace"}</span>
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
              <p>{vi ? "CHÀO BUỔI SÁNG, ALEX" : "GOOD MORNING, ALEX"}</p>
              <h3>{vi ? "Duy trì đà học tập." : "Keep your momentum."}</h3>
              <div className="preview-course">
                <i>JS</i>
                <div>
                  <b>JavaScript Fundamentals</b>
                  <ProgressBar value={50} />
                  <small>{vi ? "Hoàn thành 2/4 bài học" : "2 of 4 lessons completed"}</small>
                </div>
                <span>→</span>
              </div>
              <div className="preview-stats">
                <div>
                  <b>75</b>
                  <small>{vi ? "XP tích lũy" : "XP earned"}</small>
                </div>
                <div>
                  <b>2</b>
                  <small>{vi ? "Bài học hoàn thành" : "Lessons done"}</small>
                </div>
              </div>
            </div>
          </div>
          <span className="float-card">
            ✦ <b>{vi ? "Đang tiến bộ" : "On a roll"}</b>
            <small>{vi ? "Duy trì học tập 2 ngày" : "2-day learning rhythm"}</small>
          </span>
        </div>
      </section>
      <section className="section">
        <div className="section-head">
          <div>
            <span className="eyebrow">{vi ? "BẠN SẼ HỌC GÌ VÀ BẮT ĐẦU RA SAO" : "WHAT YOU’LL LEARN & HOW IT WORKS"}</span>
            <h2>{vi ? "Ba bước từ tò mò đến tự tin." : "Three steps from curiosity to confidence."}</h2>
          </div>
        </div>
        <div className="home-overview-grid">
          <article className="home-overview-card">
            <span className="home-overview-number">01</span>
            <span className="home-overview-icon" aria-hidden="true">&lt;/&gt;</span>
            <h3>{vi ? "Nền tảng Web & Frontend" : "Web & Frontend Foundations"}</h3>
            <p>{vi ? "Xây dựng trang web rõ ràng, thích ứng tốt với HTML, CSS và những kiến thức nền tảng về trình duyệt." : "Build clear, responsive pages with HTML, CSS, and the browser fundamentals behind the web."}</p>
          </article>
          <article className="home-overview-card">
            <span className="home-overview-number">02</span>
            <span className="home-overview-icon" aria-hidden="true">JS</span>
            <h3>{vi ? "Ngôn ngữ lập trình cốt lõi" : "Core Programming Languages"}</h3>
            <p>{vi ? "Học JavaScript và tư duy lập trình qua những ví dụ nhỏ giúp bạn dễ dàng áp dụng từng khái niệm." : "Learn JavaScript and programming logic through small examples that make each idea easier to apply."}</p>
          </article>
          <article className="home-overview-card">
            <span className="home-overview-number">03</span>
            <span className="home-overview-icon" aria-hidden="true">⌘</span>
            <h3>{vi ? "Thực hành và gợi ý có hướng dẫn" : "Hands-On Practice & Guided Hints"}</h3>
            <p>{vi ? "Thực hành trong quá trình học, làm việc với Terminal và Git, đồng thời nhận gợi ý để hiểu bước tiếp theo." : "Practice as you go, work with Terminal and Git, and use guided hints to understand your next step."}</p>
          </article>
        </div>
        <div className="home-overview-cta">
          <p>{vi ? "Sẵn sàng tìm điểm bắt đầu của bạn?" : "Ready to find your starting point?"}</p>
          <Button to="/learning-paths" className="public-primary-cta">{vi ? "Khám phá lộ trình học" : "Explore Curriculum"}</Button>
        </div>
      </section>
    </>
  );
}

export function ForgotPassword() {
  const { preferences } = useSettings();
  const isVietnamese = preferences.language === "VI";
  return (
    <AuthLayout
      title={isVietnamese ? "Quên mật khẩu" : "Forgot your password?"}
      subtitle={isVietnamese ? "Khôi phục quyền truy cập tài khoản PlavSky." : "Recover access to your PlavSky account."}
    >
      <p className="registration-note">
        {isVietnamese
          ? "Tính năng đặt lại mật khẩu chưa được bật trong bản demo này. Vui lòng liên hệ quản trị viên để được hỗ trợ."
          : "Password reset is not enabled in this frontend demo. Contact an administrator for help."}
      </p>
      <Link className="button primary full" to="/login">
        {isVietnamese ? "Quay lại đăng nhập" : "Back to sign in"}
      </Link>
    </AuthLayout>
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
  const { preferences } = useSettings();
  const vi = preferences.language === "VI";
  const features = [
    { title: vi ? "Sứ mệnh" : "Our mission", icon: "target", tone: "blue", body: vi ? "Giúp hành trình học lập trình trở nên rõ ràng với lộ trình có cấu trúc, bài tập thực tế và nhịp độ chủ động." : "Make the early stages of coding more navigable with clear structure, relevant practice, and a pace learners can own.", highlights: vi ? ["Lộ trình rõ ràng", "Thực hành có định hướng"] : ["Clear learning paths", "Guided practice"], tags: [] },
    { title: vi ? "Triết lý" : "Our philosophy", icon: "lightbulb", tone: "violet", body: vi ? "Hiểu trước khi ghi nhớ. Thực hành trước khi tiến lên. Những bước nhỏ, đều đặn tạo nên năng lực bền vững." : "Understand before you memorize. Practice before you move on. Small, consistent steps compound into real capability.", highlights: vi ? ["Hiểu bản chất", "Tiến bộ từng bước"] : ["Understand deeply", "Progress consistently"], tags: [] },
    { title: vi ? "Bạn có thể học gì" : "What you can learn", icon: "code", tone: "cyan", body: vi ? "Xây dựng nền tảng web, tư duy lập trình và kỹ năng công cụ để tự tin quản lý dự án thực tế." : "Build web foundations, programming logic, and practical tooling skills to manage real projects with confidence.", highlights: [], tags: ["HTML & CSS", "JavaScript", "Python", "Terminal & Git"] },
  ];
  const iconPaths = { target: <><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/></>, lightbulb: <><path d="M9 18h6M10 22h4M8.5 14.5A7 7 0 1 1 15.5 14.5c-.9.7-1.3 1.5-1.5 2.5h-4c-.2-1-.6-1.8-1.5-2.5Z"/></>, code: <><path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 4l-4 16"/></> };
  return (
    <div className="narrow-page">
      <span className="eyebrow">ABOUT PLAVSKY</span>
      <h1>Learning code should feel open, not overwhelming.</h1>
      <p className="lead">
        PlavSky is a focused learning environment for people building their
        programming foundations—one useful idea at a time.
      </p>
      <div className="about-grid">
        {features.map((feature) => <Card key={feature.icon} className={`about-feature-card about-feature-${feature.tone}`}>
          <div className="about-feature-top"><span className="about-feature-icon"><svg viewBox="0 0 24 24" aria-hidden="true">{iconPaths[feature.icon]}</svg></span><span className="about-feature-kicker">{vi ? "PLAVSKY NỀN TẢNG" : "THE PLAVSKY APPROACH"}</span></div>
          <h2>{feature.title}</h2><p>{feature.body}</p>
          {feature.highlights.length > 0 && <ul className="about-feature-highlights">{feature.highlights.map((item) => <li key={item}>{item}</li>)}</ul>}
          {feature.tags.length > 0 && <div className="about-feature-tags">{feature.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
        </Card>)}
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
        <h1>Questions about learning to code?</h1>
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
            <Button type="submit" className="public-primary-cta">Prepare message</Button>
          </form>
        )}
      </Card>
    </div>
  );
}
function AuthForm({ register = false }) {
  const nav = useNavigate();
  const { preferences } = useSettings();
  const language = preferences.language;
  const { configured, session, signInWithGoogle, signInWithPassword, signUp, verifyOtp, resendOtp, verifyCaptcha, signOut } = useAuth();
  const {
    state,
    setState,
    persistenceStatus,
    registerTeacherAccount,
  } = useDemo();
  const [data, setData] = useState({
    name: "",
    email: readRememberedEmail(),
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
  const [rememberEmail, setRememberEmail] = useState(Boolean(readRememberedEmail()));
  const [captchaProof, setCaptchaProof] = useState(false);
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);
  const [googlePickerOpen, setGooglePickerOpen] = useState(false);
  const [pendingRegistration, setPendingRegistration] = useState(null);
  const [otp, setOtp] = useState("");
  const [otpRecord, setOtpRecord] = useState(null);
  const [clock, setClock] = useState(Date.now());
  const [googleError, setGoogleError] = useState("");
  const [authApiConfig, setAuthApiConfig] = useState(null);
  const [authApiAvailable, setAuthApiAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lockout] = useState(() => createLoginLockout());
  const [lockStatus, setLockStatus] = useState(() => lockout.status(readRememberedEmail()));
  const selectedDemoAccount = !configured ? getStoredAccounts(state).find((account) => account.email === normalizeEmail(data.email)) : null;
  let needsDemoCredential = false;
  if (selectedDemoAccount) {
    try { needsDemoCredential = !sessionStorage.getItem(`plavsky_demo_credential:${selectedDemoAccount.email}`); } catch { needsDemoCredential = true; }
  }
  const t = (en, vi) => language === "VI" ? vi : en;
  const passwordRequirements = getPasswordRequirements(data.password);
  const passwordStrong = passwordRequirements.every((item) => item.met);
  const updateCaptcha = useCallback((proof) => setCaptchaProof(proof), []);
  const captchaPassed = Boolean(captchaProof);

  useEffect(() => {
    let active = true;
    getAuthConfig().then((config) => { if (active) { setAuthApiConfig(config); setAuthApiAvailable(true); } }).catch(() => { if (active) setAuthApiAvailable(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => { setLockStatus(lockout.status(data.email)); }, [clock, data.email, lockout]);
  useEffect(() => {
    if (!configured || !session || register) return;
    const profile = { id: session.user.id, name: session.user.user_metadata?.name || session.user.user_metadata?.full_name || session.user.email?.split("@")[0] || "PlavSky User", email: normalizeEmail(session.user.email), role: session.user.user_metadata?.role || "Student" };
    setState((current) => ({ ...current, profile, authenticated: true }));
    nav("/dashboard", { replace: true });
  }, [configured, session, register, setState, nav]);

  const startVerification = async (registration) => {
    const record = createEmailOtp();
    if (configured) {
      const { error: signupError } = await signUp({ email: registration.profile.email, password: registration.password, options: { data: { name: registration.profile.name, role: registration.profile.role }, emailRedirectTo: `${window.location.origin}/login` } });
      if (signupError) throw signupError;
      setOtpRecord({ external: true, expiresAt: Date.now() + 10 * 60_000, resendAt: Date.now() + 30_000 });
    } else {
      setOtpRecord(record);
    }
    setPendingRegistration(registration);
    setOtp("");
    setError("");
  };

  const completeRegistration = async () => {
    const registration = pendingRegistration;
    if (!configured) {
      try { sessionStorage.setItem(`plavsky_demo_credential:${registration.profile.email}`, await createDemoCredential(registration.password)); } catch { return setError(t("Secure local credential storage is unavailable in this browser.", "Không thể lưu thông tin đăng nhập an toàn trong trình duyệt này.")); }
    }
    if (registration.existingDemo) {
      const account = registration.account;
      if (account.status === "suspended") return setError(t("This account is suspended. Contact an administrator.", "Tài khoản này đã bị tạm khóa. Vui lòng liên hệ quản trị viên."));
      setState((current) => ({ ...current, profile: account.profile, accountStatus: account.status || "active", registeredAt: account.registeredAt || null, progress: account.progress || {}, xp: account.xp || 0, history: account.history || [], quizResults: account.quizResults || {}, preferences: account.preferences || { compact: false, reminders: true }, authenticated: true }));
      nav("/dashboard", { replace: true });
      return;
    }
    if (registration.profile.role === "Teacher") {
      const result = registerTeacherAccount(registration.profile, registration.registrationCode);
      if (result.error) return setError(result.error);
    } else {
      const accountState = { profile: registration.profile, accountStatus: "active", registeredAt: new Date().toISOString(), progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true } };
      const account = snapshotAccount(accountState);
      setState((current) => {
        const connectionRequest = registration.profile.role === "Parent"
          ? createParentConnectionRequest(current, registration.profile, registration.profile.learnerEmail)
          : null;
        return {
          ...current,
          ...(registration.profile.role === "Student" ? { studentSequence: registration.sequence + 1 } : {}),
          profile: registration.profile,
          progress: {}, xp: 0, history: [], quizResults: {},
          preferences: accountState.preferences,
          authenticated: true,
          accounts: saveAccountSnapshot(getStoredAccounts(current), account),
          ...(connectionRequest ? {
            parentStudentConnections: [
              ...((current.parentStudentConnections || []).filter((item) =>
                item.parentEmail !== connectionRequest.parentEmail ||
                item.studentEmail !== connectionRequest.studentEmail,
              )),
              connectionRequest,
            ],
          } : {}),
        };
      });
    }
    nav("/dashboard", { replace: true });
  };

  const submitOtp = async (event) => {
    event.preventDefault();
    setError("");
    if (!otpRecord || otpRecord.expiresAt <= clock) return setError(t("This verification code has expired. Request a new code.", "Mã xác minh đã hết hạn. Hãy yêu cầu mã mới."));
    if (otpRecord.external) {
      let verified;
      let verifyError;
      try {
        const result = await verifyOtp({ email: pendingRegistration.profile.email, token: otp, type: "email" });
        verified = result.data;
        verifyError = result.error;
      } catch { return setError(t("Verification service is unavailable. Please try again.", "Dịch vụ xác minh hiện không khả dụng. Vui lòng thử lại.")); }
      if (verifyError) return setError(t("The verification code is invalid or expired.", "Mã xác minh không hợp lệ hoặc đã hết hạn."));
      if (pendingRegistration.existingUnverified) {
        const user = verified?.user;
        const profile = { id: user?.id || createAccountId(), name: user?.user_metadata?.name || pendingRegistration.profile.name, email: pendingRegistration.profile.email, role: user?.user_metadata?.role || pendingRegistration.profile.role };
        setState((current) => ({ ...current, profile, authenticated: true }));
        nav("/dashboard", { replace: true });
        return;
      }
    } else {
      const result = verifyEmailOtp(otpRecord, otp, clock);
      if (!result.valid) return setError(t("The verification code is invalid or expired.", "Mã xác minh không hợp lệ hoặc đã hết hạn."));
    }
    await completeRegistration();
  };

  const resendVerification = async () => {
    if (!otpRecord || otpRecord.resendAt > clock) return;
    if (otpRecord.external) {
      let resendError;
      try { ({ error: resendError } = await resendOtp(pendingRegistration.profile.email)); }
      catch { return setError(t("Unable to resend the verification code. Please try again.", "Không thể gửi lại mã xác minh. Vui lòng thử lại.")); }
      if (resendError) return setError(t("Unable to resend the verification code. Please try again.", "Không thể gửi lại mã xác minh. Vui lòng thử lại."));
      setOtpRecord({ ...otpRecord, resendAt: clock + 30_000, expiresAt: clock + 10 * 60_000 });
    } else setOtpRecord(createEmailOtp());
    setOtp("");
  };

  const chooseGoogleAccount = (role) => {
    const email = `demo.${role.toLowerCase()}@gmail.com`;
    const existing = getStoredAccounts(state).find((account) => account.email === email);
    const profile = existing?.profile || { id: createAccountId(), name: `Demo ${role}`, email, role };
    const accountState = existing || { profile, accountStatus: "active", registeredAt: new Date().toISOString(), progress: {}, xp: 0, history: [], quizResults: {}, preferences: { compact: false, reminders: true } };
    setState((current) => ({ ...current, ...accountState, profile, authenticated: true, accounts: saveAccountSnapshot(getStoredAccounts(current), snapshotAccount({ ...accountState, profile })) }));
    setGooglePickerOpen(false);
    nav("/dashboard", { replace: true });
  };

  const handleGoogle = async () => {
    setGoogleError("");
    if (!configured && !authApiAvailable) return setGooglePickerOpen(true);
    setBusy(true);
    try {
      const { error: oauthError } = await signInWithGoogle();
    if (oauthError) setGoogleError(t("Google sign-in failed. Please try again.", "Đăng nhập Google thất bại. Vui lòng thử lại."));
  } catch { setGoogleError(t("Google sign-in failed. Please try again.", "Đăng nhập Google thất bại. Vui lòng thử lại.")); }
    finally { setBusy(false); }
  };

  const handleDemoLogin = () => {
    setGoogleError("");
    setGooglePickerOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (pendingRegistration) return;
    if (!captchaPassed) return setError(t("Complete the CAPTCHA challenge to continue.", "Hãy hoàn thành CAPTCHA để tiếp tục."));
    if (typeof captchaProof === "string" && !authApiAvailable) {
      if (!configured) return setError(t("CAPTCHA verification service is unavailable. Please try again.", "Dịch vụ xác minh CAPTCHA hiện không khả dụng. Vui lòng thử lại."));
      let captchaResult;
      let captchaError;
      try { ({ data: captchaResult, error: captchaError } = await verifyCaptcha(captchaProof)); }
      catch { return setError(t("CAPTCHA verification is unavailable. Please try again.", "Dịch vụ xác minh CAPTCHA hiện không khả dụng. Vui lòng thử lại.")); }
      if (captchaError || !captchaResult?.success) return setError(t("CAPTCHA verification failed. Please try again.", "Xác minh CAPTCHA thất bại. Vui lòng thử lại."));
    }
    if (persistenceStatus !== "ready") {
      return setError(t("Your profile is still loading. Please try again.", "Hồ sơ đang được tải. Vui lòng thử lại."));
    }
    if (
      (register && !data.name.trim()) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim()) ||
      (register && !passwordStrong) ||
      (!register && !data.password) ||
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
        (!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.learnerEmail.trim()) || /^PPSE\d{6}$/i.test(data.learnerEmail.trim())) ||
          !data.relationship))
    )
      return setError(
        register
          ? t("Complete all required fields and meet every password requirement.", "Hãy điền đầy đủ thông tin và đáp ứng mọi yêu cầu về mật khẩu.")
          : t("Invalid email or password", "Email hoặc mật khẩu không hợp lệ"),
      );

    const email = normalizeEmail(data.email);
    writeRememberedEmail(email, rememberEmail);
    const currentLock = lockout.status(email);
    if (!register && currentLock.locked) return setError(t(`Too many attempts. Try again in ${Math.ceil(currentLock.remainingMs / 1000)} seconds.`, `Quá nhiều lần thử. Hãy thử lại sau ${Math.ceil(currentLock.remainingMs / 1000)} giây.`));
    const accounts = getStoredAccounts(state);
    const selectedStudent = register && data.role === "Parent"
      ? accounts.find((account) => account.role === "Student" && (
          account.email === normalizeEmail(data.learnerEmail) ||
          account.profile?.studentId?.toUpperCase() === data.learnerEmail.trim().toUpperCase()
        ))
      : null;
    if (register && data.role === "Teacher") {
      const code = (state.teacherRegistrationCodes || []).find((item) => item.code === data.registrationCode.trim().toUpperCase());
      const codeStatus = !code ? "invalid" : code.status === "revoked" ? "revoked" : new Date(`${code.expiresOn}T23:59:59`).getTime() < Date.now() ? "expired" : code.usageCount >= code.maxUses ? "exhausted" : "active";
      if (codeStatus !== "active") return setError(t("A valid, active Admin-issued Teacher Registration Code is required.", "Cần mã đăng ký giáo viên hợp lệ, còn hiệu lực do Admin cấp."));
    }
    if (register && data.role === "Parent" && !selectedStudent)
      return setError(t("No existing Student account matches that email or Student ID.", "Không tìm thấy tài khoản Student hiện có khớp với email hoặc mã Student ID này."));
    if (!register) {
      if (authApiAvailable) {
        if (typeof captchaProof !== "string") return setError(t("Complete the Cloudflare Turnstile verification to continue.", "Hãy hoàn tất xác minh Cloudflare Turnstile để tiếp tục."));
        setBusy(true);
        try {
          const result = await loginWithPassword({ email, password: data.password, captchaToken: captchaProof });
          const accountRole = ({ ADMIN: "Admin", TEACHER: "Teacher", STUDENT: "Student", PARENT: "Parent" })[result.user?.role];
          if (!accountRole) throw new Error(t("This account has no valid role assigned.", "Tài khoản chưa được gán vai trò hợp lệ."));
          if (accountRole !== data.role) throw new Error(t(`This account is registered as ${accountRole}, not ${data.role}.`, `Tài khoản này thuộc vai trò ${accountRole}, không phải ${data.role}.`));
          saveAuthSession(result);
          lockout.succeed(email); setLockStatus(lockout.status(email));
          setState((current) => ({ ...current, profile: { id: result.user.id, name: result.user.full_name || email.split("@")[0], email, role: accountRole, studentId: result.user.student_code || undefined, avatarUrl: result.user.avatar_url || undefined }, authenticated: true }));
          nav("/dashboard", { replace: true });
        } catch (reason) {
          lockout.fail(email); setLockStatus(lockout.status(email));
          setCaptchaProof(false); setCaptchaResetSignal((value) => value + 1);
          setError(reason.message || t("Invalid email or password", "Email hoặc mật khẩu không hợp lệ"));
        } finally { setBusy(false); }
        return;
      }
      if (configured) {
        setBusy(true);
        signInWithPassword({ email, password: data.password }).then(async ({ data: result, error: authError }) => {
          setBusy(false);
          if (authError || !result.user) {
            if (authError?.code === "email_not_confirmed") {
              const pendingRole = result?.user?.user_metadata?.role;
              if (pendingRole && pendingRole !== data.role) {
                setError(t(`This account is registered as ${pendingRole}, not ${data.role}. Select the correct account role.`, `Tài khoản này thuộc vai trò ${pendingRole}, không phải ${data.role}. Hãy chọn đúng vai trò tài khoản.`));
                return;
              }
              setPendingRegistration({ profile: { id: "", name: email.split("@")[0], email, role: data.role }, password: data.password, existingUnverified: true });
              setOtpRecord({ external: true, expiresAt: Date.now() + 10 * 60_000, resendAt: Date.now() });
              return;
            }
            const next = lockout.fail(email); setLockStatus(next);
            setError(t("Invalid email or password", "Email hoặc mật khẩu không hợp lệ")); return;
          }
          lockout.succeed(email); setLockStatus(lockout.status(email));
          const accountRole = result.user.user_metadata?.role;
          if (!AUTHENTICATED_ROLES.includes(accountRole)) {
            await signOut();
            setError(t("This account has no valid role assigned. Contact an administrator.", "Tài khoản chưa được gán vai trò hợp lệ. Vui lòng liên hệ quản trị viên."));
            return;
          }
          if (accountRole !== data.role) {
            await signOut();
            setError(t(`This account is registered as ${accountRole}, not ${data.role}. Select the correct account role.`, `Tài khoản này thuộc vai trò ${accountRole}, không phải ${data.role}. Hãy chọn đúng vai trò tài khoản.`));
            return;
          }
          const profile = { id: result.user.id, name: result.user.user_metadata?.name || email.split("@")[0], email, role: accountRole };
          setState((current) => ({ ...current, profile, authenticated: true })); nav("/dashboard");
        }).catch(() => {
          setBusy(false);
          const next = lockout.fail(email); setLockStatus(next);
          setError(t("Invalid email or password", "Email hoặc mật khẩu không hợp lệ"));
        });
        return;
      }
      const account = accounts.find((item) => item.email === email);
      if (account && account.role !== data.role) {
        const next = lockout.fail(email); setLockStatus(next);
        return setError(t(`This account is registered as ${account.role}, not ${data.role}. Select the correct account role.`, `Tài khoản này thuộc vai trò ${account.role}, không phải ${data.role}. Hãy chọn đúng vai trò tài khoản.`));
      }
      const demoCredential = sessionStorage.getItem(`plavsky_demo_credential:${email}`);
      if (account && !demoCredential) {
        if (account.status === "suspended") return setError(t("This account is suspended. Contact an administrator.", "Tài khoản này đã bị tạm khóa. Vui lòng liên hệ quản trị viên."));
        if (!passwordStrong) return setError(t("Set a strong 12-character password to verify this demo account in the current session.", "Hãy đặt mật khẩu mạnh tối thiểu 12 ký tự để xác minh tài khoản demo trong phiên này."));
        startVerification({ profile: account.profile, password: data.password, existingDemo: true, account }).catch(() => setError(t("Unable to start demo account verification. Please try again.", "Không thể bắt đầu xác minh tài khoản demo. Vui lòng thử lại.")));
        return;
      }
      const credentialValid = await verifyDemoCredential(demoCredential, data.password);
      if (!account || !credentialValid || account.status === "suspended") {
        const next = lockout.fail(email); setLockStatus(next);
        return setError(t("Invalid email or password", "Email hoặc mật khẩu không hợp lệ"));
      }
      lockout.succeed(email); setLockStatus(lockout.status(email));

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

    if (register && authApiAvailable && data.role === "Student") {
      if (typeof captchaProof !== "string") return setError(t("Complete the Cloudflare Turnstile verification to continue.", "Hãy hoàn tất xác minh Cloudflare Turnstile để tiếp tục."));
      setBusy(true);
      try {
        const result = await registerWithPassword({ email, full_name: data.name.trim(), password: data.password, captchaToken: captchaProof });
        saveAuthSession(result);
        const profile = { id: result.user.id, name: result.user.full_name, email, role: "Student", studentId: result.user.student_code || undefined, enrollmentYear: data.enrollmentYear, learningFocus: data.learningFocus };
        setState((current) => ({ ...current, profile, authenticated: true }));
        nav("/dashboard", { replace: true });
      } catch (reason) { setError(reason.message || t("Registration could not be completed.", "Không thể hoàn tất đăng ký.")); }
      finally { setBusy(false); }
      return;
    }
    if (accounts.some((account) => account.email === email)) return setError(t("An account already uses this email.", "Email này đã được đăng ký."));

    if (data.role === "Teacher") {
      const profile = { id: createAccountId(), name: data.name.trim(), email, role: "Teacher", organization: data.organization.trim() };
      startVerification({ profile, registrationCode: data.registrationCode, password: data.password }).catch((reason) => setError(reason.message));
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
              learnerEmail: selectedStudent?.email || data.learnerEmail.trim(),
              relationship: data.relationship,
            };
    const profile = {
      id: createAccountId(),
      name: data.name.trim(),
      email,
      role: data.role,
      ...roleDetails,
    };
    startVerification({ profile, sequence, password: data.password }).catch((reason) => setError(reason.message));
  };
  return (
    <AuthLayout
      title={pendingRegistration ? t("Verify your email", "Xác minh email") : register ? t("Create your account", "Tạo tài khoản") : t("Welcome back", "Chào mừng trở lại")}
      subtitle={
        pendingRegistration
          ? t(`Enter the 6-digit code sent to ${pendingRegistration.profile.email}.`, `Nhập mã gồm 6 chữ số đã gửi đến ${pendingRegistration.profile.email}.`)
          : register
            ? t("Verify your email to activate your PlavSky account.", "Xác minh email để kích hoạt tài khoản PlavSky.")
            : configured ? t("Sign in securely to your PlavSky account.", "Đăng nhập an toàn vào tài khoản PlavSky.") : t("Local demo sign-in is available on this device.", "Có thể đăng nhập bản demo trực tiếp trên thiết bị này.")
      }
    >
      {pendingRegistration ? (
        <>
          {!configured && <div className="verification-inbox" role="status"><strong>{t("Demo Verification Inbox", "Hộp thư xác minh bản demo")}</strong><span>{t("Use this one-time code to finish registration:", "Sử dụng mã dùng một lần này để hoàn tất đăng ký:")}</span><code>{otpRecord?.code}</code><small>{t("This demo code is shown locally because no email delivery service is configured.", "Mã demo hiển thị tại đây vì chưa cấu hình dịch vụ gửi email.")}</small></div>}
          <form onSubmit={submitOtp} noValidate>
            <label>{t("6-digit verification code", "Mã xác minh 6 chữ số")}<input aria-label={t("6-digit verification code", "Mã xác minh 6 chữ số")} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
            <p className="registration-note">{t(`Code expires in ${Math.max(0, Math.ceil((otpRecord?.expiresAt - clock) / 1000))} seconds.`, `Mã hết hạn sau ${Math.max(0, Math.ceil((otpRecord?.expiresAt - clock) / 1000))} giây.`)}</p>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button primary full" type="submit" disabled={otp.length !== 6}>{t("Verify email and continue", "Xác minh email và tiếp tục")} →</button>
            <button className="settings-secondary full" type="button" onClick={resendVerification} disabled={!otpRecord || otpRecord.resendAt > clock}>{otpRecord?.resendAt > clock ? t(`Resend code in ${Math.ceil((otpRecord.resendAt - clock) / 1000)}s`, `Gửi lại mã sau ${Math.ceil((otpRecord.resendAt - clock) / 1000)} giây`) : t("Resend verification code", "Gửi lại mã xác minh")}</button>
          </form>
        </>
      ) : (
      <form onSubmit={submit} noValidate>
        {register && (
          <label>
            {t("Name", "Họ và tên")}
            <input
              autoComplete="name"
              value={data.name}
              onChange={(e) => setData({ ...data, name: e.target.value })}
            />
          </label>
        )}
        {!register && (
          <label>
            {t("Account role", "Vai trò tài khoản")}
            <select aria-label={t("Account role", "Vai trò tài khoản")} value={data.role} onChange={(e) => setData({ ...data, role: e.target.value })}>
              {AUTHENTICATED_ROLES.map((role) => <option key={role} value={role}>{t(role, ({ Student: "Học sinh", Teacher: "Giáo viên", Parent: "Phụ huynh", Admin: "Quản trị viên" })[role])}</option>)}
            </select>
          </label>
        )}
        {register && (
          <label>
            {t("Account role", "Vai trò tài khoản")}
            <select
              value={data.role}
              onChange={(e) =>
                setData({ ...data, role: e.target.value })
              }
            >
              {REGISTERABLE_ROLES.map((role) => (
                <option key={role} value={role}>
                  {t(role, ({ Student: "Học sinh", Teacher: "Giáo viên", Parent: "Phụ huynh" })[role])}
                </option>
              ))}
            </select>
          </label>
        )}
        {register && data.role === "Student" && (
          <>
            <label>
              {t("Enrollment year", "Năm nhập học")}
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
              {t("Learning focus", "Lĩnh vực học tập")}
              <select
                value={data.learningFocus}
                onChange={(e) =>
                  setData({ ...data, learningFocus: e.target.value })
                }
              >
                <option value="">{t("Choose a learning focus", "Chọn lĩnh vực học tập")}</option>
                <option value="Web development">{t("Web development", "Phát triển web")}</option>
                <option value="Programming fundamentals">{t("Programming fundamentals", "Lập trình cơ bản")}</option>
                <option value="Command line">{t("Command line", "Dòng lệnh")}</option>
              </select>
            </label>
          </>
        )}
        {register && data.role === "Teacher" && (
          <>
            <label>
              {t("School or organization", "Trường học hoặc tổ chức")}
              <input
                autoComplete="organization"
                value={data.organization}
                onChange={(e) =>
                  setData({ ...data, organization: e.target.value })
                }
              />
            </label>
            <label>
              {t("Admin-issued Teacher Registration Code", "Mã đăng ký giáo viên do Admin cấp")}
              <input
                autoComplete="off"
                value={data.registrationCode}
                onChange={(e) =>
                  setData({ ...data, registrationCode: e.target.value })
                }
              />
            </label>
            <p className="registration-note">
              {t("Enter an active code created in the Admin demo workspace. Codes are stored in this browser and are not secure authorization.", "Nhập mã còn hiệu lực được tạo trong không gian quản trị demo. Mã được lưu trong trình duyệt này và không phải cơ chế xác thực an toàn.")}
            </p>
          </>
        )}
        {register && data.role === "Parent" && (
          <>
            <label>
              {t("Student email or Student ID", "Email hoặc mã Student ID")}
              <input
                type="text"
                autoComplete="off"
                value={data.learnerEmail}
                onChange={(e) =>
                  setData({ ...data, learnerEmail: e.target.value })
                }
              />
            </label>
            <label>
              {t("Relationship to learner", "Mối quan hệ với học sinh")}
              <select
                value={data.relationship}
                onChange={(e) =>
                  setData({ ...data, relationship: e.target.value })
                }
              >
                <option value="">{t("Choose a relationship", "Chọn mối quan hệ")}</option>
                <option value="Parent">{t("Parent", "Phụ huynh")}</option>
                <option value="Guardian">{t("Guardian", "Người giám hộ")}</option>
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
            onChange={(e) => { setData({ ...data, email: e.target.value }); setLockStatus(lockout.status(e.target.value)); }}
          />
        </label>
        {!register && <label className="auth-checkbox"><input type="checkbox" aria-label={t("Save this address", "Lưu địa chỉ này")} checked={rememberEmail} onChange={(event) => { setRememberEmail(event.target.checked); writeRememberedEmail(data.email, event.target.checked); }} />{t("Remember my email", "Ghi nhớ email của tôi")}</label>}
        <label>
          {t("Password", "Mật khẩu")}
          <input
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            value={data.password}
            onChange={(e) => setData({ ...data, password: e.target.value })}
          />
        </label>
        {!register && <Link className="forgot-password-link" to="/forgot-password">{t("Forgot password?", "Quên mật khẩu?")}</Link>}
        {needsDemoCredential && <p className="registration-note">{t("This account needs a new session password. Complete the local email verification step to continue.", "Tài khoản cần mật khẩu mới cho phiên này. Hãy hoàn tất bước xác minh email bản demo để tiếp tục.")}</p>}
        {register && <div className="password-strength" aria-live="polite"><strong>{t("Password requirements", "Yêu cầu mật khẩu")}</strong><ul>{passwordRequirements.map((item) => <li key={item.id} data-met={item.met}>{item.met ? "✓" : "○"} {t(item.label, ({ length: "Ít nhất 12 ký tự", lower: "Một chữ thường", upper: "Một chữ hoa", number: "Một chữ số", symbol: "Một ký tự đặc biệt" })[item.id])}</li>)}</ul></div>}
        {register && (
          <label>
            {t("Confirm password", "Xác nhận mật khẩu")}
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
            {t("This demo stores profile details in this browser. Roles are informational and do not provide secure access control.", "Bản demo lưu thông tin hồ sơ trong trình duyệt này. Vai trò chỉ mang tính thông tin và không cung cấp cơ chế kiểm soát truy cập an toàn.")}
          </p>
        )}
        <CaptchaWidget language={language} onChange={updateCaptcha} resetSignal={captchaResetSignal} />
        {!register && lockStatus.locked && <p className="form-error" role="alert">{t(`Login locked. Try again in ${Math.ceil(lockStatus.remainingMs / 1000)} seconds.`, `Đăng nhập bị khóa. Hãy thử lại sau ${Math.ceil(lockStatus.remainingMs / 1000)} giây.`)}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <Button type="submit" className="full" disabled={busy || !captchaPassed || (!register && lockStatus.locked)}>{busy ? t("Please wait…", "Vui lòng chờ…") : register ? t("Create account", "Tạo tài khoản") : configured ? t("Sign in", "Đăng nhập") : t("Sign in to demo", "Đăng nhập bản demo")} →</Button>
        <div className="auth-google">
          <div className="auth-divider">{t("or", "hoặc")}</div>
          <div className="auth-option-grid">
            <button type="button" className="google-button demo-login-button" onClick={handleDemoLogin} disabled={busy}>
              {t("Login demo account", "Đăng nhập tài khoản demo")}
            </button>
            <div className="auth-google-option">
              {authApiConfig?.googleClientId ? <GoogleAuthButton register={register} onAuthenticated={(result) => { saveAuthSession(result); const role = ({ ADMIN: "Admin", TEACHER: "Teacher", STUDENT: "Student", PARENT: "Parent" })[result.user?.role] || "Student"; setState((current) => ({ ...current, profile: { id: result.user.id, name: result.user.full_name || result.user.email, email: normalizeEmail(result.user.email), role, studentId: result.user.student_code || undefined, avatarUrl: result.user.avatar_url || undefined }, authenticated: true })); nav("/dashboard", { replace: true }); }} onError={setGoogleError} /> : <button type="button" className="google-button" onClick={handleGoogle} disabled={busy}><span aria-hidden="true">G</span>{t("Sign in with Google", "Đăng nhập bằng Google")}</button>}
            </div>
          </div>
          {googleError && <p className="form-error" role="alert">{googleError}</p>}
        </div>
        <p className="form-foot">
          {register ? t("Already exploring? ", "Đã sẵn sàng khám phá? ") : t("New to PlavSky? ", "Mới đến với PlavSky? ")}
          <Link to={register ? "/login" : "/register"}>
            {register ? t("Sign in", "Đăng nhập") : t("Create a demo profile", "Tạo hồ sơ demo")}
          </Link>
        </p>
        {!register && (
          <p className="form-foot">
            {t("First-time demo setup? ", "Lần đầu thiết lập bản demo? ")} <Link to="/admin-bootstrap">{t("Initialize Demo Admin", "Khởi tạo quản trị viên demo")}</Link>
          </p>
        )}
      </form>
      )}
      {googlePickerOpen && <div className="google-picker-backdrop" role="presentation" onClick={() => setGooglePickerOpen(false)}><section className="google-picker" role="dialog" aria-modal="true" aria-labelledby="google-picker-title" onClick={(event) => event.stopPropagation()}><button type="button" className="google-picker-close" aria-label={t("Close", "Đóng")} onClick={() => setGooglePickerOpen(false)}>×</button><h3 id="google-picker-title">{t("Choose a demo account", "Chọn tài khoản demo")}</h3><p>{t("Select a sample account to continue in demo mode.", "Chọn tài khoản mẫu để tiếp tục trong chế độ demo.")}</p>{["Student", "Teacher", "Parent"].map((role) => <button type="button" className="google-account-option" key={role} onClick={() => chooseGoogleAccount(role)}><span className="google-account-avatar">{role[0]}</span><span><strong>{`Demo ${role}`}</strong><small>{`demo.${role.toLowerCase()}@gmail.com`}</small></span><span>›</span></button>)}</section></div>}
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
