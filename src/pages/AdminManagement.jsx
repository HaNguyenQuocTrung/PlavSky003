import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
import { useDemo, getStoredAccounts } from "../context/DemoContext";
import { getCorrectAnswer, getManagementQuestions } from "../data/adminData";
import { AdminQuestionBankManager } from "./QuestionBankPage";
import { useUiText } from "../context/SettingsContext";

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
  const t = useUiText();
  return (
    <div className="page-title">
      <div>
        <span className="eyebrow">
          {t("ADMIN MANAGEMENT", "QUẢN TRỊ HỆ THỐNG")}
        </span>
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
  const t = useUiText();
  const { state, setAdminAccountStatus } = useDemo();
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("All");
  const [status, setStatus] = useState("All");
  const [actionError, setActionError] = useState("");
  const [pendingAction, setPendingAction] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const accounts = getStoredAccounts(state);
  const actorEmail = String(state.profile.email || "").trim().toLowerCase();
  const actorIsSuperAdmin = state.profile.adminLevel === "SuperAdmin" || actorEmail === "hatrung25112004@gmail.com";
  const isAccountBanned = (account) => ["banned", "disabled", "suspended"].includes(account.status);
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
        (status === "Banned"
          ? isAccountBanned(account)
          : status === "Active" ? account.status === "active" : true)) &&
      text.includes(query.trim().toLowerCase())
    );
  });
  const isSelf = (account) => account.profile?.id === state.profile.id || String(account.email || "").trim().toLowerCase() === actorEmail;
  const protectionReason = (account) => isSelf(account)
    ? t("You cannot manage your own account.", "Không thể tự quản lý tài khoản của chính mình.")
    : account.adminLevel === "SuperAdmin"
      ? t("SuperAdmin accounts are protected.", "Tài khoản SuperAdmin được bảo vệ.")
      : account.role === "Admin" && !actorIsSuperAdmin
        ? t("Only a SuperAdmin can manage another Admin.", "Chỉ SuperAdmin mới có thể quản lý Admin khác.")
        : "";
  const confirmAccountAction = async () => {
    if (!pendingAction || actionBusy) return;
    setActionBusy(true);
    const command = pendingAction.type === "ban" ? "banned" : pendingAction.type === "unban" ? "active" : "delete";
    const result = await setAdminAccountStatus(pendingAction.account.profile.id, command);
    setActionBusy(false);
    if (result.error) { setActionError(result.error); return; }
    setActionError("");
    setPendingAction(null);
  };
  const changeRole = async (account, nextRole) => {
    if (!roles.includes(nextRole) || nextRole === account.role) return;
    if (protectionReason(account) || (nextRole === "Admin" && !actorIsSuperAdmin)) return;
    if (!window.confirm(`${t("Change role", "Đổi vai trò")} ${account.email} ${t("to", "thành")} ${nextRole}?`)) return;
    const result = await setAdminAccountStatus(account.email, nextRole);
    setActionError(result.error || "");
  };
  return (
    <AdminPage>
      <PageHeader
        title={t("Accounts", "Tài khoản")}
        description={t(
          "Manage account roles, Cognito access, and account lifecycle with protected SuperAdmin controls.",
          "Quản lý vai trò, quyền truy cập Cognito và vòng đời tài khoản với các biện pháp bảo vệ SuperAdmin.",
        )}
      />
      <div className="admin-filters">
        <label>
          {t("Search accounts", "Tìm kiếm tài khoản")}
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t(
              "Name, email, or Student ID",
              "Tên, email hoặc mã học sinh",
            )}
          />
        </label>
        <label>
          {t("Role", "Vai trò")}
          <select
            value={role}
            onChange={(event) => setRole(event.target.value)}
          >
            <option value="All">{t("All", "Tất cả")}</option>
            {roles.map((item) => (
              <option key={item}>
                {t(
                  item,
                  {
                    Student: "Học sinh",
                    Teacher: "Giáo viên",
                    Parent: "Phụ huynh",
                    Admin: "Quản trị viên",
                  }[item],
                )}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Account status", "Trạng thái tài khoản")}
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="All">{t("All", "Tất cả")}</option>
            <option value="Active">{t("Active", "Đang hoạt động")}</option>
            <option value="Banned">{t("Banned", "Đã cấm")}</option>
          </select>
        </label>
      </div>
      {actionError && (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      )}
      {!filtered.length ? (
        <Card>
          <Empty title={t("No accounts found", "Không tìm thấy tài khoản")}>
            {t(
              "Try changing the search or filters.",
              "Hãy thay đổi từ khóa hoặc bộ lọc.",
            )}
          </Empty>
        </Card>
      ) : (
        <div className="admin-record-list">
          {filtered.map((account) => (
            <Card
              className="admin-record"
              key={account.email}
              data-notification-target={account.email}
            >
              <div className="admin-record-heading">
                <div>
                  <h2>
                    {account.profile.name ||
                      t("Unnamed account", "Tài khoản chưa có tên")}
                  </h2>
                  <p>{account.email}</p>
                </div>
                <span className="badge">
                  {t(
                    account.role,
                    {
                      Student: "Học sinh",
                      Teacher: "Giáo viên",
                      Parent: "Phụ huynh",
                      Admin: "Quản trị viên",
                    }[account.role],
                  )}
                </span>
                {account.adminLevel && <span className="badge" title={account.adminLevel === "SuperAdmin" ? t("Highest authority", "Quyền quản trị cao nhất") : t("Administrator", "Quản trị viên")}>
                  {account.adminLevel}
                </span>}
              </div>
              <div className="admin-account-control">
                <span
                  className={`feedback-status ${isAccountBanned(account) ? "closed" : "resolved"}`}
                >
                  {isAccountBanned(account)
                    ? t("Banned", "Đã cấm")
                    : t("Active", "Đang hoạt động")}
                </span>
                <span title={protectionReason(account) || (isAccountBanned(account) ? t("Restore Cognito sign-in and access.", "Khôi phục đăng nhập Cognito và quyền truy cập.") : t("Disable Cognito sign-in and revoke active sessions.", "Vô hiệu hóa đăng nhập Cognito và thu hồi phiên hiện tại."))}>
                  <Button type="button" variant="secondary" disabled={Boolean(protectionReason(account))} onClick={() => setPendingAction({ type: isAccountBanned(account) ? "unban" : "ban", account })}>
                    {isAccountBanned(account) ? t("Unban account", "Bỏ cấm tài khoản") : t("Ban account", "Cấm tài khoản")}
                  </Button>
                </span>
                <span title={protectionReason(account) || t("Permanently delete this Cognito user and account record.", "Xóa vĩnh viễn người dùng Cognito và hồ sơ tài khoản.")}>
                  <Button type="button" variant="secondary" disabled={Boolean(protectionReason(account))} onClick={() => setPendingAction({ type: "delete", account })}>
                    {t("Delete", "Xóa")}
                  </Button>
                </span>
              </div>
              <details>
                <summary>
                  {t("Inspect profile details", "Xem chi tiết hồ sơ")}
                </summary>
                <dl className="admin-detail-list">
                  <div>
                    <dt>{t("Email", "Email")}</dt>
                    <dd>{account.email}</dd>
                  </div>
                  <div>
                    <dt>{t("Role", "Vai trò")}</dt>
                    <dd>
                      {t(
                        account.role,
                        {
                          Student: "Học sinh",
                          Teacher: "Giáo viên",
                          Parent: "Phụ huynh",
                          Admin: "Quản trị viên",
                        }[account.role],
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Update role", "Cập nhật vai trò")}</dt>
                    <dd>
                      <select aria-label={`${t("Update role", "Cập nhật vai trò")} ${account.email}`} value={account.role} disabled={Boolean(protectionReason(account))} title={protectionReason(account)} onChange={(event) => changeRole(account, event.target.value)}>
                        {roles.map((item) => <option key={item} value={item} disabled={item === "Admin" && !actorIsSuperAdmin}>{t(item, { Student: "Học sinh", Teacher: "Giáo viên", Parent: "Phụ huynh", Admin: "Quản trị viên" }[item])}</option>)}
                      </select>
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Status", "Trạng thái")}</dt>
                    <dd>
                      {isAccountBanned(account)
                        ? t("Banned", "Đã cấm")
                        : t("Active", "Đang hoạt động")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Registered", "Ngày đăng ký")}</dt>
                    <dd>
                      {account.registeredAt
                        ? new Date(account.registeredAt).toLocaleString()
                        : t(
                            "Unavailable in existing record",
                            "Không có trong dữ liệu hiện tại",
                          )}
                    </dd>
                  </div>
                  {profileFields.map(([key, label]) =>
                    account.profile[key] ? (
                      <div key={key}>
                        <dt>
                          {t(
                            label,
                            {
                              "Student ID": "Mã học sinh",
                              "Enrollment year": "Năm nhập học",
                              "Learning focus": "Trọng tâm học tập",
                              Organization: "Tổ chức",
                              "Learner email": "Email học sinh",
                              Relationship: "Mối quan hệ",
                            }[label],
                          )}
                        </dt>
                        <dd>{account.profile[key]}</dd>
                      </div>
                    ) : null,
                  )}
                </dl>
                {account.role === "Student" && (
                  <div className="admin-account-inspection">
                    <h3>{t("Learning records", "Dữ liệu học tập")}</h3>
                    <p>
                      {t("Completed lessons:", "Bài học đã hoàn thành:")}{" "}
                      {Object.values(account.progress || {}).reduce(
                        (count, lessons) =>
                          count + (Array.isArray(lessons) ? lessons.length : 0),
                        0,
                      )}
                    </p>
                    <h4>
                      {t("Progress by learning path", "Tiến độ theo lộ trình")}
                    </h4>
                    {Object.entries(account.progress || {}).length ? (
                      Object.entries(account.progress).map(
                        ([pathId, lessonIds]) => (
                          <p key={pathId}>
                            {pathId}:{" "}
                            {Array.isArray(lessonIds) ? lessonIds.length : 0}{" "}
                            {t("completed lesson(s)", "bài học đã hoàn thành")}
                          </p>
                        ),
                      )
                    ) : (
                      <p className="muted">
                        {t(
                          "No completed path lessons recorded.",
                          "Chưa ghi nhận bài học nào đã hoàn thành.",
                        )}
                      </p>
                    )}
                    <h4>{t("Quiz results", "Kết quả kiểm tra")}</h4>
                    {Object.keys(account.quizResults || {}).length ? (
                      Object.entries(account.quizResults).map(
                        ([quizId, result]) => (
                          <p key={quizId}>
                            {quizId}: {result.score}/{result.total}
                            {result.date
                              ? ` · ${new Date(result.date).toLocaleString()}`
                              : ""}
                          </p>
                        ),
                      )
                    ) : (
                      <p className="muted">
                        {t(
                          "No quiz results recorded.",
                          "Chưa ghi nhận kết quả kiểm tra.",
                        )}
                      </p>
                    )}
                    <h4>{t("Assignment submissions", "Bài tập đã nộp")}</h4>
                    {(Array.isArray(state.assignmentSubmissions)
                      ? state.assignmentSubmissions
                      : []
                    )
                      .filter(
                        (submission) =>
                          submission.studentEmail === account.email,
                      )
                      .map((submission) => (
                        <p key={submission.id}>
                          {(state.assignments || []).find(
                            (item) => item.id === submission.assignmentId,
                          )?.title || submission.assignmentId}
                          {" · "}
                          {t(
                            submission.status,
                            {
                              submitted: "Đã nộp",
                              graded: "Đã chấm",
                              in_progress: "Đang thực hiện",
                            }[submission.status],
                          )}
                          {Number.isFinite(submission.score)
                            ? ` · ${submission.score}/${submission.totalPoints}`
                            : ""}
                        </p>
                      ))}
                    <h4>{t("Recent activity", "Hoạt động gần đây")}</h4>
                    {(account.history || []).length ? (
                      account.history.slice(0, 10).map((activity, index) => (
                        <p key={`${activity.id || "activity"}:${index}`}>
                          {activity.label} ·{" "}
                          {activity.detail ||
                            t("No details", "Không có chi tiết")}{" "}
                          ·{" "}
                          {activity.date
                            ? new Date(activity.date).toLocaleString()
                            : t("Date unavailable", "Không có ngày")}
                        </p>
                      ))
                    ) : (
                      <p className="muted">
                        {t(
                          "No activity history is available.",
                          "Không có lịch sử hoạt động.",
                        )}
                      </p>
                    )}
                  </div>
                )}
                {account.role === "Teacher" && (
                  <div className="admin-account-inspection">
                    <h3>{t("Owned classrooms", "Lớp học phụ trách")}</h3>
                    {(state.classrooms || [])
                      .filter((item) => item.teacherEmail === account.email)
                      .map((item) => (
                        <p key={item.id}>
                          {item.name} ·{" "}
                          {t(
                            item.status,
                            {
                              active: "Đang hoạt động",
                              archived: "Đã lưu trữ",
                            }[item.status],
                          )}{" "}
                          · {(item.members || []).length}{" "}
                          {t("enrolled", "đã tham gia")}
                        </p>
                      ))}
                    {!(state.classrooms || []).some(
                      (item) => item.teacherEmail === account.email,
                    ) && (
                      <p className="muted">
                        {t("No classrooms recorded.", "Chưa có lớp học.")}
                      </p>
                    )}
                  </div>
                )}
                {account.role === "Parent" && (
                  <div className="admin-account-inspection">
                    <h3>{t("Parent connections", "Kết nối phụ huynh")}</h3>
                    {(state.parentStudentConnections || [])
                      .filter((item) => item.parentEmail === account.email)
                      .map((item) => (
                        <p key={item.id}>
                          {item.studentEmail} ·{" "}
                          {t(
                            item.status,
                            {
                              approved: "Đã duyệt",
                              pending: "Đang chờ",
                              rejected: "Đã từ chối",
                              disconnected: "Đã ngắt kết nối",
                            }[item.status],
                          )}
                        </p>
                      ))}
                    {!(state.parentStudentConnections || []).some(
                      (item) => item.parentEmail === account.email,
                    ) && (
                      <p className="muted">
                        {t(
                          "No connection records.",
                          "Chưa có dữ liệu kết nối.",
                        )}
                      </p>
                    )}
                  </div>
                )}
                <p className="muted">
                  {t(
                    "Credentials and authentication secrets are not displayed.",
                    "Thông tin đăng nhập và mã xác thực không được hiển thị.",
                  )}
                </p>
              </details>
            </Card>
          ))}
        </div>
      )}
      {pendingAction && <div className="editor-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !actionBusy) setPendingAction(null); }}>
        <section className="card" role="dialog" aria-modal="true" aria-labelledby="account-action-title" style={{ width: "min(480px, 100%)", padding: 24 }}>
          <h2 id="account-action-title">{pendingAction.type === "delete" ? t("Delete account?", "Xóa tài khoản?") : pendingAction.type === "ban" ? t("Ban account?", "Cấm tài khoản?") : t("Unban account?", "Bỏ cấm tài khoản?")}</h2>
          <p>{pendingAction.type === "delete"
            ? t(`This permanently deletes ${pendingAction.account.email} from Cognito and removes its account record.`, `Thao tác này xóa vĩnh viễn ${pendingAction.account.email} khỏi Cognito và xóa hồ sơ tài khoản.`)
            : pendingAction.type === "ban"
              ? t(`This disables ${pendingAction.account.email} in Cognito and signs out all active sessions.`, `Thao tác này vô hiệu hóa ${pendingAction.account.email} trong Cognito và đăng xuất mọi phiên đang hoạt động.`)
              : t(`This re-enables Cognito sign-in for ${pendingAction.account.email}.`, `Thao tác này bật lại đăng nhập Cognito cho ${pendingAction.account.email}.`)}</p>
          {actionError && <p className="form-error" role="alert">{actionError}</p>}
          <div className="admin-account-control">
            <Button type="button" variant="secondary" disabled={actionBusy} onClick={() => setPendingAction(null)}>{t("Cancel", "Hủy")}</Button>
            <Button type="button" disabled={actionBusy} onClick={confirmAccountAction}>{actionBusy ? t("Working…", "Đang xử lý…") : t("Confirm", "Xác nhận")}</Button>
          </div>
        </section>
      </div>}
    </AdminPage>
  );
}

export function AdminQuestions() {
  const t = useUiText();
  const { state } = useDemo();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({
    subject: "All",
    language: "All",
    path: "All",
    type: "All",
  });
  const questions = getManagementQuestions(state, true);
  const options = (key) =>
    [
      ...new Set(questions.map((question) => question[key]).filter(Boolean)),
    ].sort((a, b) => a.localeCompare(b));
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
        <option value="All">{t("All", "Tất cả")}</option>
        {values.map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
    </label>
  );
  return (
    <AdminPage>
      <PageHeader
        title={t("Questions", "Câu hỏi")}
        description={t(
          "Built-in lesson and practice content, plus the shared Teacher Question Bank.",
          "Nội dung bài học, luyện tập và Ngân hàng câu hỏi dùng chung của giáo viên.",
        )}
      />
      <div className="admin-filters admin-filters-wide">
        <label>
          {t("Search questions", "Tìm kiếm câu hỏi")}
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t(
              "Question, answer, or explanation",
              "Câu hỏi, đáp án hoặc giải thích",
            )}
          />
        </label>
        {filterControl("subject", t("Subject", "Môn học"), options("subject"))}
        {filterControl(
          "language",
          t("Programming language", "Ngôn ngữ lập trình"),
          options("language"),
        )}
        {filterControl(
          "path",
          t("Learning path", "Lộ trình học"),
          options("pathTitle"),
        )}
        {filterControl(
          "type",
          t("Question type", "Loại câu hỏi"),
          options("type"),
        )}
      </div>
      <p className="muted">
        {filtered.length} of {questions.length} questions
      </p>
      {!filtered.length ? (
        <Card>
          <Empty title={t("No questions found", "Không tìm thấy câu hỏi")}>
            {t(
              "Try changing the filters or search terms.",
              "Hãy thay đổi bộ lọc hoặc từ khóa tìm kiếm.",
            )}
          </Empty>
        </Card>
      ) : (
        <div className="admin-record-list">
          {filtered.map((question) => (
            <Card className="admin-record admin-question" key={question.id}>
              <div className="admin-record-heading">
                <span className="badge">{question.type}</span>
                <span>
                  {question.subject} · {question.language}
                </span>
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
              <p>
                <b>{t("Correct answer:", "Đáp án đúng:")}</b>{" "}
                {getCorrectAnswer(question)}
              </p>
              {question.explanation && (
                <p>
                  <b>{t("Explanation:", "Giải thích:")}</b>{" "}
                  {question.explanation}
                </p>
              )}
              {question.pathTitle && (
                <small>
                  {t("Learning path:", "Lộ trình học:")} {question.pathTitle}
                </small>
              )}
            </Card>
          ))}
        </div>
      )}
      <AdminQuestionBankManager />
    </AdminPage>
  );
}

export function AdminFeedback() {
  const t = useUiText();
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
  const save = async (item, event) => {
    event.preventDefault();
    const result = await updateFeedback(item.id, {
      status: event.currentTarget.elements.status.value,
      note: notes[item.id] || "",
    });
    setMessages((current) => ({
      ...current,
      [item.id]:
        result.error || t("Feedback record updated.", "Đã cập nhật phản hồi."),
    }));
    if (!result.error) setNotes((current) => ({ ...current, [item.id]: "" }));
  };
  return (
    <AdminPage>
      <PageHeader
        title={t("Feedback management", "Quản lý phản hồi")}
        description={t(
          "Review submissions from signed-in and unauthenticated visitors.",
          "Xem phản hồi từ người dùng đã đăng nhập và khách truy cập.",
        )}
      />
      <div className="admin-filters admin-feedback-filters">
        <label>
          {t("Search feedback", "Tìm kiếm phản hồi")}
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Subject or description", "Tiêu đề hoặc mô tả")}
          />
        </label>
        <label>
          {t("Category", "Danh mục")}
          <select
            value={filters.category}
            onChange={(event) => setFilter("category", event.target.value)}
          >
            <option value="All">{t("All", "Tất cả")}</option>
            {categories.map((item) => (
              <option key={item}>
                {t(
                  item,
                  {
                    "Bug Report": "Báo lỗi",
                    "Feature Request": "Yêu cầu tính năng",
                    "UI/UX Improvement": "Cải thiện giao diện/trải nghiệm",
                    "Content Issue": "Lỗi nội dung",
                    Other: "Khác",
                  }[item],
                )}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Submitter role", "Vai trò người gửi")}
          <select
            value={filters.role}
            onChange={(event) => setFilter("role", event.target.value)}
          >
            <option value="All">{t("All", "Tất cả")}</option>
            {rolesWithAnonymous.map((item) => (
              <option key={item}>
                {t(
                  item,
                  {
                    Student: "Học sinh",
                    Teacher: "Giáo viên",
                    Parent: "Phụ huynh",
                    Admin: "Quản trị viên",
                    Unauthenticated: "Chưa đăng nhập",
                  }[item],
                )}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Status", "Trạng thái")}
          <select
            value={filters.status}
            onChange={(event) => setFilter("status", event.target.value)}
          >
            <option value="All">{t("All", "Tất cả")}</option>
            {statuses.map((item) => (
              <option key={item}>
                {t(
                  item,
                  {
                    New: "Mới",
                    "In Review": "Đang xem xét",
                    Resolved: "Đã xử lý",
                    Closed: "Đã đóng",
                  }[item],
                )}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!filtered.length ? (
        <Card>
          <Empty title={t("No feedback submissions", "Chưa có phản hồi")}>
            {t(
              "New submissions will appear here.",
              "Phản hồi mới sẽ hiển thị tại đây.",
            )}
          </Empty>
        </Card>
      ) : (
        <div className="admin-record-list">
          {filtered.map((item) => (
            <Card
              className="admin-record admin-feedback-record"
              key={item.id}
              data-notification-target={item.id}
            >
              <div className="admin-record-heading">
                <span className="badge">{item.category}</span>
                <span
                  className={`feedback-status ${item.status?.toLowerCase().replaceAll(" ", "-")}`}
                >
                  {t(
                    item.status || "New",
                    {
                      New: "Mới",
                      "In Review": "Đang xem xét",
                      Resolved: "Đã xử lý",
                      Closed: "Đã đóng",
                    }[item.status || "New"],
                  )}
                </span>
              </div>
              <h2>{item.subject}</h2>
              <p className="feedback-description">{item.description}</p>
              <div className="admin-feedback-meta">
                <span>{new Date(item.submittedAt).toLocaleString()}</span>
                <span>
                  {t("Route:", "Đường dẫn:")} <code>{item.route || "/"}</code>
                </span>
                <span>
                  {t("Submitter:", "Người gửi:")}{" "}
                  {item.submitter?.name || t("Anonymous", "Ẩn danh")}
                  {item.submitter?.email ? ` · ${item.submitter.email}` : ""}
                  {item.submitter?.role ? ` · ${item.submitter.role}` : ""}
                </span>
              </div>
              <details className="admin-feedback-history">
                <summary>
                  {t(
                    "Status history and internal notes",
                    "Lịch sử trạng thái và ghi chú nội bộ",
                  )}
                </summary>
                <h3>{t("Status history", "Lịch sử trạng thái")}</h3>
                {(item.statusHistory || []).map((entry, index) => (
                  <p key={`${item.id}:status:${index}`}>
                    {entry.status} ·{" "}
                    {new Date(entry.changedAt).toLocaleString()} ·{" "}
                    {entry.changedBy}
                  </p>
                ))}
                <h3>
                  {t(
                    "Internal Admin notes",
                    "Ghi chú nội bộ của quản trị viên",
                  )}
                </h3>
                {(item.internalNotes || []).length === 0 ? (
                  <p className="muted">
                    {t("No internal notes.", "Chưa có ghi chú nội bộ.")}
                  </p>
                ) : (
                  item.internalNotes.map((entry, index) => (
                    <p key={`${item.id}:note:${index}`}>
                      {entry.note} ·{" "}
                      {new Date(entry.createdAt).toLocaleString()} ·{" "}
                      {entry.createdBy}
                    </p>
                  ))
                )}
              </details>
              <form
                className="admin-feedback-edit"
                onSubmit={(event) => save(item, event)}
              >
                <label>
                  {t("Status", "Trạng thái")}
                  <select name="status" defaultValue={item.status || "New"}>
                    {statuses.map((status) => (
                      <option key={status}>
                        {t(
                          status,
                          {
                            New: "Mới",
                            "In Review": "Đang xem xét",
                            Resolved: "Đã xử lý",
                            Closed: "Đã đóng",
                          }[status],
                        )}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Internal note", "Ghi chú nội bộ")}
                  <textarea
                    value={notes[item.id] || ""}
                    onChange={(event) =>
                      setNotes((current) => ({
                        ...current,
                        [item.id]: event.target.value,
                      }))
                    }
                    maxLength={2000}
                    rows={2}
                    placeholder={t(
                      "Visible to Admins only",
                      "Chỉ quản trị viên mới thấy",
                    )}
                  />
                </label>
                <Button type="submit" variant="secondary">
                  {t("Save update", "Lưu cập nhật")}
                </Button>
                {messages[item.id] && (
                  <span role="status">{messages[item.id]}</span>
                )}
              </form>
            </Card>
          ))}
        </div>
      )}
    </AdminPage>
  );
}

export function AdminOverview({ state }) {
  const t = useUiText();
  const accounts = getStoredAccounts(state);
  const questions = getManagementQuestions(state);
  const bankQuestions = Array.isArray(state.questionBank)
    ? state.questionBank
    : [];
  const classrooms = Array.isArray(state.classrooms) ? state.classrooms : [];
  const assignments = Array.isArray(state.assignments) ? state.assignments : [];
  const submissions = Array.isArray(state.assignmentSubmissions)
    ? state.assignmentSubmissions
    : [];
  const connections = Array.isArray(state.parentStudentConnections)
    ? state.parentStudentConnections
    : [];
  const feedback = Array.isArray(state.feedback) ? state.feedback : [];
  const activeAccounts = accounts.filter(
    (account) => account.status !== "suspended",
  );
  const suspendedAccounts = accounts.length - activeAccounts.length;
  const activeClassrooms = classrooms.filter(
    (item) => item.status === "active",
  );
  const archivedClassrooms = classrooms.length - activeClassrooms.length;
  const publishedAssignments = assignments.filter(
    (item) => item.status === "published",
  );
  const expectedSubmissions = publishedAssignments.reduce(
    (total, assignment) => {
      const classroom = classrooms.find(
        (item) => item.id === assignment.classId,
      );
      return total + (classroom?.members?.length || 0);
    },
    0,
  );
  const submittedCount = submissions.filter((submission) =>
    ["submitted", "graded"].includes(submission.status),
  ).length;
  const statusCounts = statuses.map((status) => ({
    status,
    count: feedback.filter((item) => (item.status || "New") === status).length,
  }));
  const connectionStatuses = [
    "approved",
    "pending",
    "rejected",
    "disconnected",
  ];
  const activity = Array.isArray(state.adminActivity)
    ? state.adminActivity
    : [];
  return (
    <>
      <div className="admin-role-counts">
        {roles.map((role) => (
          <Card key={role}>
            <span>
              {t(
                `${role} accounts`,
                {
                  Student: "Tài khoản học sinh",
                  Teacher: "Tài khoản giáo viên",
                  Parent: "Tài khoản phụ huynh",
                  Admin: "Tài khoản quản trị",
                }[role],
              )}
            </span>
            <b>{accounts.filter((account) => account.role === role).length}</b>
          </Card>
        ))}
      </div>
      <div className="metric-grid admin-metrics">
        <Card>
          <b>{accounts.length}</b>
          <span>{t("Total accounts", "Tổng tài khoản")}</span>
        </Card>
        <Card>
          <b>{activeAccounts.length}</b>
          <span>{t("Active accounts", "Tài khoản hoạt động")}</span>
        </Card>
        <Card>
          <b>{suspendedAccounts}</b>
          <span>{t("Suspended accounts", "Tài khoản bị tạm khóa")}</span>
        </Card>
        <Card>
          <b>
            {activeClassrooms.length}/{classrooms.length}
          </b>
          <span>
            {t("Active / total classrooms", "Lớp hoạt động / tổng số")}
          </span>
        </Card>
        <Card>
          <b>{archivedClassrooms}</b>
          <span>{t("Archived classrooms", "Lớp đã lưu trữ")}</span>
        </Card>
        <Card>
          <b>{assignments.length}</b>
          <span>{t("Total assignments", "Tổng bài tập")}</span>
        </Card>
        <Card>
          <b>
            {expectedSubmissions
              ? `${Math.round((submittedCount / expectedSubmissions) * 100)}%`
              : "—"}
          </b>
          <span>
            {t(
              "Published assignment submissions",
              "Bài nộp của bài tập đã đăng",
            )}
          </span>
          <small>
            {expectedSubmissions
              ? `${submittedCount}/${expectedSubmissions} ${t("expected", "dự kiến")}`
              : t("No expected submissions", "Chưa có bài nộp dự kiến")}
          </small>
        </Card>
        <Card>
          <b>{bankQuestions.length}</b>
          <span>{t("Question Bank records", "Câu hỏi trong ngân hàng")}</span>
        </Card>
        <Card>
          <b>{bankQuestions.filter((item) => item.archived).length}</b>
          <span>{t("Archived Bank questions", "Câu hỏi đã lưu trữ")}</span>
        </Card>
        <Card>
          <b>{questions.length}</b>
          <span>{t("All available questions", "Tất cả câu hỏi hiện có")}</span>
        </Card>
        <Card>
          <b>{feedback.length}</b>
          <span>{t("Feedback submissions", "Phản hồi đã gửi")}</span>
        </Card>
      </div>
      <div className="admin-relationship-summary">
        <Card>
          <h2>
            {t("Parent–Student connections", "Kết nối Phụ huynh–Học sinh")}
          </h2>
          {connectionStatuses.map((status) => (
            <div className="admin-status-row" key={status}>
              <span>
                {t(
                  status,
                  {
                    approved: "Đã phê duyệt",
                    pending: "Đang chờ",
                    rejected: "Đã từ chối",
                    disconnected: "Đã ngắt kết nối",
                  }[status],
                )}
              </span>
              <b>
                {connections.filter((item) => item.status === status).length}
              </b>
            </div>
          ))}
        </Card>
        <Card>
          <h2>{t("Assignments", "Bài tập")}</h2>
          {["draft", "published", "archived"].map((status) => (
            <div className="admin-status-row" key={status}>
              <span>
                {t(
                  status,
                  {
                    draft: "Bản nháp",
                    published: "Đã đăng",
                    archived: "Đã lưu trữ",
                  }[status],
                )}
              </span>
              <b>
                {assignments.filter((item) => item.status === status).length}
              </b>
            </div>
          ))}
          <p className="muted">
            {submissions.length}{" "}
            {t("submissions recorded", "bài nộp đã ghi nhận")} ·{" "}
            {submissions.filter((item) => item.status === "graded").length}{" "}
            {t("graded", "đã chấm")}
          </p>
        </Card>
      </div>
      <Card className="admin-status-summary">
        <div className="section-head compact">
          <h2>{t("Feedback by status", "Phản hồi theo trạng thái")}</h2>
        </div>
        {statusCounts.map(({ status, count }) => (
          <div className="admin-status-row" key={status}>
            <span>
              {t(
                status,
                {
                  New: "Mới",
                  "In Review": "Đang xem xét",
                  Resolved: "Đã xử lý",
                  Closed: "Đã đóng",
                }[status],
              )}
            </span>
            <b>{count}</b>
          </div>
        ))}
      </Card>
      <div className="admin-quick-links">
        <Button to="/admin/accounts" variant="secondary">
          {t("Manage accounts", "Quản lý tài khoản")}
        </Button>
        <Button to="/admin/classrooms" variant="secondary">
          {t("Manage classrooms", "Quản lý lớp học")}
        </Button>
        <Button to="/admin/connections" variant="secondary">
          {t("Manage connections", "Quản lý kết nối")}
        </Button>
        <Button to="/admin/questions" variant="secondary">
          {t("Browse questions", "Duyệt câu hỏi")}
        </Button>
        <Button to="/admin/assignments" variant="secondary">
          {t("Review assignments", "Xem bài tập")}
        </Button>
        <Button to="/admin/feedback" variant="secondary">
          {t("Review feedback", "Xem phản hồi")}
        </Button>
        <Button to="/admin/registration-codes" variant="secondary">
          {t("Registration Codes", "Mã đăng ký")}
        </Button>
        <Button to="/admin/activity" variant="secondary">
          {t("Activity history", "Lịch sử hoạt động")}
        </Button>
      </div>
      <Card className="admin-recent-activity">
        <div className="section-head compact">
          <h2>
            {t("Recent administrative activity", "Hoạt động quản trị gần đây")}
          </h2>
          <Button to="/admin/activity" variant="ghost">
            {t("View history", "Xem lịch sử")}
          </Button>
        </div>
        {activity.length ? (
          activity.slice(0, 5).map((item) => (
            <div className="admin-status-row" key={item.id}>
              <span>{item.summary}</span>
              <small>
                {new Date(item.timestamp).toLocaleString()} · {item.actorName}
              </small>
            </div>
          ))
        ) : (
          <p className="muted">
            {t(
              "No administrative action history is recorded yet.",
              "Chưa có lịch sử thao tác quản trị.",
            )}
          </p>
        )}
      </Card>
      <p className="muted admin-demo-note">
        {t(
          "Counts come from stored records. A dash means no denominator or data is available; no historical Admin events are generated before activity tracking was added.",
          "Số liệu được lấy từ dữ liệu đã lưu. Dấu gạch ngang biểu thị thiếu dữ liệu hoặc mẫu số; các thao tác quản trị trước khi có tính năng theo dõi không được tạo bổ sung.",
        )}
      </p>
    </>
  );
}
