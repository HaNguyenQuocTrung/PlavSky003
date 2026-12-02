import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useDemo } from "../context/DemoContext";
import { useSettings } from "../context/SettingsContext";
import { paths, quizzes } from "../data/learningData";
import { Button, Card, Empty, ProgressBar } from "../components/UI";

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const tomorrow = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const dateLabel = (value) =>
  value ? new Date(value).toLocaleDateString() : "—";
const parentErrorVi = {
  "Enter a valid Student ID in PPSEYYNNNN format.":
    "Vui lòng nhập mã học sinh đúng định dạng PPSEYYNNNN.",
  "No Student account was found for that Student ID.":
    "Không tìm thấy tài khoản học sinh với mã này.",
  "This Student is already connected to another Parent.":
    "Học sinh này đã kết nối với phụ huynh khác.",
  "A request to this Student is already pending.":
    "Yêu cầu kết nối với học sinh này đang chờ xử lý.",
  "You are already connected to this Student.":
    "Bạn đã kết nối với học sinh này.",
  "Enter a goal title.": "Vui lòng nhập tên mục tiêu.",
  "Enter a goal target.": "Vui lòng nhập kết quả cần đạt.",
  "Goals can be managed only for an approved connected Student.":
    "Chỉ có thể quản lý mục tiêu cho học sinh đã được duyệt kết nối.",
  "Goal deadlines must be in the future.":
    "Hạn chót của mục tiêu phải là ngày trong tương lai.",
};
const useParentData = () => {
  const demo = useDemo();
  const { t, preferences } = useSettings();
  const [selectedEmail, setSelectedEmail] = useState("");
  const connections = (demo.state.parentStudentConnections || []).filter(
    (item) =>
      item.parentEmail === demo.state.profile.email.trim().toLowerCase(),
  );
  const students = demo.getParentConnectedStudents();
  const activeEmail = students.some((item) => item.email === selectedEmail)
    ? selectedEmail
    : students[0]?.email || "";
  const overview = activeEmail
    ? demo.getParentStudentOverview(activeEmail)
    : null;
  const goals = activeEmail ? demo.getParentGoalsForStudent(activeEmail) : [];
  const tr = (en, vi) => (preferences.language === "VI" ? vi : en);
  return {
    ...demo,
    t,
    preferences,
    tr,
    connections,
    students,
    activeEmail,
    setSelectedEmail,
    overview,
    goals,
  };
};
function PageHeader({ eyebrow, title, description, children }) {
  return (
    <header className="page-title parent-page-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </header>
  );
}
function StudentSwitcher({ data }) {
  if (!data.students.length) return null;
  return (
    <label className="parent-student-switcher">
      {data.tr("Active student", "Học sinh đang xem")}
      <select
        aria-label={data.tr("Active student", "Học sinh đang xem")}
        value={data.activeEmail}
        onChange={(event) => data.setSelectedEmail(event.target.value)}
      >
        {data.students.map((student) => (
          <option key={student.email} value={student.email}>
            {student.name}
          </option>
        ))}
      </select>
    </label>
  );
}
function NoStudent({ data }) {
  return (
    <Card className="parent-onboarding">
      <div className="parent-onboarding-copy">
        <span className="eyebrow">{data.tr("GET STARTED", "BẮT ĐẦU")}</span>
        <h2>
          {data.tr(
            "Connect a student to follow their learning",
            "Kết nối học sinh để theo dõi quá trình học tập",
          )}
        </h2>
        <p>
          {data.tr(
            "You can follow progress after the student approves your request.",
            "Bạn có thể theo dõi tiến độ sau khi học sinh phê duyệt yêu cầu kết nối.",
          )}
        </p>
      </div>
      <ol className="parent-onboarding-steps">
        <li>
          <span>1</span>
          <div>
            <b>{data.tr("Ask for their Student ID", "Xin mã học sinh")}</b>
            <small>
              {data.tr(
                "The learner can find it in their Student workspace.",
                "Học sinh có thể tìm mã trong không gian học tập.",
              )}
            </small>
          </div>
        </li>
        <li>
          <span>2</span>
          <div>
            <b>{data.tr("Send a connection request", "Gửi yêu cầu kết nối")}</b>
            <small>
              {data.tr(
                "Enter the ID on the Student connections page.",
                "Nhập mã tại trang Kết nối học sinh.",
              )}
            </small>
          </div>
        </li>
        <li>
          <span>3</span>
          <div>
            <b>
              {data.tr("Wait for student approval", "Chờ học sinh phê duyệt")}
            </b>
            <small>
              {data.tr(
                "Their learning information appears after approval.",
                "Thông tin học tập sẽ hiển thị sau khi được duyệt.",
              )}
            </small>
          </div>
        </li>
      </ol>
      <Button to="/parent/connections">
        {data.tr("Connect Student", "Kết nối học sinh")} →
      </Button>
    </Card>
  );
}
function statusFor(assignment) {
  if (assignment.submissionStatus === "graded") return "Graded";
  if (assignment.submissionStatus === "submitted") return "Submitted";
  if (assignment.submissionStatus === "in_progress") return "In progress";
  return new Date(assignment.dueDate).getTime() < Date.now()
    ? "Overdue"
    : "Not started";
}
function ParentOverview({ data }) {
  const { overview, goals } = data;
  const results = Object.entries(overview?.quizResults || {}).filter(
    ([, result]) =>
      Number.isFinite(result.score) &&
      Number.isFinite(result.total) &&
      result.total > 0,
  );
  const totalScore = results.reduce((sum, [, result]) => sum + result.score, 0);
  const totalPossible = results.reduce(
    (sum, [, result]) => sum + result.total,
    0,
  );
  const average = totalPossible
    ? Math.round((totalScore / totalPossible) * 100)
    : null;
  const activeAssignments = (overview?.assignments || []).filter(
    (item) => !["graded", "submitted"].includes(item.submissionStatus),
  ).length;
  const activeGoals = goals.filter(
    (goal) => !["completed", "overdue"].includes(goal.status),
  ).length;
  const upcoming = (overview?.assignments || [])
    .filter(
      (item) => item.dueDate && new Date(item.dueDate).getTime() >= Date.now(),
    )
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    .slice(0, 3);
  const activity = (overview?.history || [])
    .slice()
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 3);
  const kpis = [
    [
      data.tr("Average score", "Điểm trung bình"),
      average === null ? "—" : `${average}%`,
    ],
    [
      data.tr("Completed quizzes", "Bài kiểm tra đã hoàn thành"),
      results.length,
    ],
    [
      data.tr("Active assignments", "Bài tập đang thực hiện"),
      activeAssignments,
    ],
    [data.tr("Active goals", "Mục tiêu đang thực hiện"), activeGoals],
  ];
  return (
    <>
      <PageHeader
        eyebrow={data.t("parentWorkspace")}
        title={data.tr("Learning at a glance", "Tổng quan học tập")}
        description={data.tr(
          "A focused snapshot of your connected student’s learning.",
          "Tóm tắt tình hình học tập của học sinh đã kết nối.",
        )}
      >
        <StudentSwitcher data={data} />
      </PageHeader>
      {!overview ? (
        <NoStudent data={data} />
      ) : (
        <>
          <div className="parent-kpi-grid">
            {kpis.map(([label, value]) => (
              <Card className="parent-kpi-card" key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </Card>
            ))}
          </div>
          <Card className="parent-overview-activity">
            <div className="parent-section-heading">
              <div>
                <h2>
                  {data.tr(
                    "Recent activity & upcoming deadlines",
                    "Hoạt động gần đây & hạn sắp tới",
                  )}
                </h2>
                <p>{overview.student.name}</p>
              </div>
            </div>
            <div className="parent-overview-columns">
              <section>
                <h3>{data.tr("Recent activity", "Hoạt động gần đây")}</h3>
                {activity.length ? (
                  activity.map((item) => (
                    <div
                      className="parent-compact-row"
                      key={`${item.id}-${item.date}`}
                    >
                      <span>
                        <b>{item.label}</b>
                        <small>{item.detail}</small>
                      </span>
                      <time>{dateLabel(item.date)}</time>
                    </div>
                  ))
                ) : (
                  <p className="muted">
                    {data.tr(
                      "No recent activity recorded.",
                      "Chưa có hoạt động gần đây.",
                    )}
                  </p>
                )}
              </section>
              <section>
                <h3>{data.tr("Upcoming deadlines", "Hạn sắp tới")}</h3>
                {upcoming.length ? (
                  upcoming.map((item) => (
                    <div className="parent-compact-row" key={item.id}>
                      <span>
                        <b>{item.title}</b>
                        <small>{item.className}</small>
                      </span>
                      <time>{dateLabel(item.dueDate)}</time>
                    </div>
                  ))
                ) : (
                  <p className="muted">
                    {data.tr(
                      "No upcoming deadlines.",
                      "Không có hạn nộp sắp tới.",
                    )}
                  </p>
                )}
              </section>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
function ParentConnections({ data }) {
  const location = useLocation();
  const [studentId, setStudentId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    const result = await data.requestParentConnection(studentId);
    if (result.error) {
      setError(
        data.preferences.language === "VI"
          ? parentErrorVi[result.error] || result.error
          : result.error,
      );
      setNotice("");
    } else {
      setStudentId("");
      setError("");
      setNotice(data.tr("Request sent.", "Đã gửi yêu cầu kết nối."));
    }
  };
  return (
    <>
      <PageHeader
        eyebrow={data.t("parentWorkspace")}
        title={data.tr("Student connections", "Kết nối học sinh")}
        description={data.tr(
          "Manage approved links and connection requests.",
          "Quản lý kết nối đã duyệt và các yêu cầu kết nối.",
        )}
      />
      <Card className="parent-connect-card">
        <h2>{data.tr("Connect with a student", "Kết nối với học sinh")}</h2>
        <p>
          {data.tr(
            "Enter the Student ID shared by the learner. Learning details stay private until approval.",
            "Nhập mã học sinh do người học chia sẻ. Thông tin học tập chỉ hiển thị sau khi được phê duyệt.",
          )}
        </p>
        <form onSubmit={submit}>
          <label htmlFor="parent-student-id">
            {data.tr("Student ID", "Mã học sinh")}
          </label>
          <div className="connection-form-row">
            <input
              id="parent-student-id"
              placeholder="PPSEYYNNNN"
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              autoComplete="off"
            />
            <Button type="submit" disabled={!studentId.trim()}>
              {data.tr("Send request", "Gửi yêu cầu")}
            </Button>
          </div>
        </form>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="form-success">
            {notice}
          </p>
        )}
      </Card>
      <section className="parent-connections-list">
        <h2>{data.tr("Your connections", "Kết nối của bạn")}</h2>
        {location.state?.onboardingMessage && <p role="status" className="form-error">{location.state.onboardingMessage}</p>}
        {data.connections.length ? (
          data.connections.map((connection) => {
            const student = data.students.find(
              (item) => item.email === connection.studentEmail,
            );
            return (
              <Card
                className="connection-record"
                key={connection.id}
                data-notification-target={connection.id}
              >
                <div className="connection-record-heading">
                  <div>
                    <h3>
                      {student?.name ||
                        connection.studentFirstName ||
                        data.tr("Student", "Học sinh")}
                    </h3>
                    <span className={`connection-status ${connection.status}`}>
                      {data.tr(
                        connection.status,
                        {
                          approved: "Đã duyệt",
                          pending: "Đang chờ",
                          rejected: "Đã từ chối",
                          disconnected: "Đã ngắt kết nối",
                        }[connection.status] || connection.status,
                      )}
                    </span>
                  </div>
                  <code>
                    {String(connection.studentId || "").slice(0, 6)}****
                  </code>
                </div>
                {connection.status !== "approved" && (
                  <p className="muted">
                    {connection.status === "pending"
                      ? data.tr(
                          "Waiting for student approval. Learning details remain private.",
                          "Đang chờ học sinh phê duyệt. Thông tin học tập vẫn được bảo mật.",
                        )
                      : data.tr(
                          "This request was rejected.",
                          "Yêu cầu này đã bị từ chối.",
                        )}
                  </p>
                )}
                <Button
                  variant="ghost"
                  onClick={() => data.removeParentConnection(connection.id)}
                >
                  {data.tr("Remove", "Gỡ kết nối")}
                </Button>
              </Card>
            );
          })
        ) : (
          <Card>
            <Empty
              title={data.tr(
                "No connection requests yet",
                "Chưa có yêu cầu kết nối",
              )}
            >
              {data.tr(
                "Your student connections will appear here.",
                "Các kết nối học sinh sẽ xuất hiện tại đây.",
              )}
            </Empty>
          </Card>
        )}
      </section>
    </>
  );
}
function ParentProgress({ data }) {
  const overview = data.overview;
  const results = Object.entries(overview?.quizResults || {}).filter(
    ([, item]) => Number.isFinite(item.score) && Number.isFinite(item.total),
  );
  const remarks = (overview?.assignments || []).filter(
    (item) =>
      item.feedback ||
      Object.values(item.manualGrades || {}).some((grade) => grade.feedback),
  );
  return (
    <>
      <PageHeader
        eyebrow={data.t("parentWorkspace")}
        title={data.tr("Learning overview", "Tổng quan tiến độ")}
        description={data.tr(
          "Subject mastery, quiz history and teacher feedback.",
          "Mức độ thành thạo, lịch sử kiểm tra và nhận xét của giáo viên.",
        )}
      >
        <StudentSwitcher data={data} />
      </PageHeader>
      {!overview ? (
        <NoStudent data={data} />
      ) : (
        <>
          <section className="parent-progress-section">
            <h2>
              {data.tr(
                "Subject & topic mastery",
                "Mức độ thành thạo môn học & chủ đề",
              )}
            </h2>
            <div className="parent-mastery-grid">
              {paths.map((path) => {
                const completed = (overview.progress[path.id] || []).length;
                const percent = Math.round(
                  (completed / Math.max(1, path.lessons.length)) * 100,
                );
                return (
                  <Card
                    className="parent-mastery-card"
                    key={path.id}
                    data-notification-target={path.id}
                  >
                    <div>
                      <h3>{data.tr(path.title, path.titleVi || path.title)}</h3>
                      <strong>{percent}%</strong>
                    </div>
                    <p>
                      {completed} / {path.lessons.length}{" "}
                      {data.tr("lessons completed", "bài học hoàn thành")}
                    </p>
                    <ProgressBar value={percent} />
                  </Card>
                );
              })}
            </div>
          </section>
          <div className="parent-progress-details">
            <Card>
              <h2>{data.tr("Quiz score history", "Lịch sử điểm kiểm tra")}</h2>
              {results.length ? (
                results.map(([id, item]) => (
                  <div className="parent-compact-row" key={id}>
                    <span>
                      <b>
                        {quizzes.find((quiz) => quiz.id === id)?.title || id}
                      </b>
                      <small>
                        {item.score}/{item.total} ·{" "}
                        {Math.round((item.score / item.total) * 100)}%
                      </small>
                    </span>
                    <time>{dateLabel(item.date)}</time>
                  </div>
                ))
              ) : (
                <p className="muted">
                  {data.tr(
                    "No quiz results recorded yet.",
                    "Chưa có kết quả kiểm tra.",
                  )}
                </p>
              )}
            </Card>
            <Card>
              <h2>
                {data.tr(
                  "Teacher grading remarks",
                  "Nhận xét chấm điểm của giáo viên",
                )}
              </h2>
              {remarks.length ? (
                remarks.map((item) => (
                  <div className="parent-remark" key={item.id}>
                    <h3>{item.title}</h3>
                    {item.feedback && <p>{item.feedback}</p>}
                    {Object.entries(item.manualGrades || {})
                      .filter(([, grade]) => grade.feedback)
                      .map(([id, grade]) => (
                        <p key={id}>{grade.feedback}</p>
                      ))}
                  </div>
                ))
              ) : (
                <p className="muted">
                  {data.tr(
                    "No teacher remarks are available yet.",
                    "Chưa có nhận xét từ giáo viên.",
                  )}
                </p>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
function ParentAssignments({ data }) {
  const overview = data.overview;
  return (
    <>
      <PageHeader
        eyebrow={data.t("parentWorkspace")}
        title={data.tr("Assignments", "Bài tập")}
        description={data.tr(
          "Homework, quizzes, due dates and teacher feedback.",
          "Bài tập về nhà, bài kiểm tra, hạn nộp và phản hồi của giáo viên.",
        )}
      >
        <StudentSwitcher data={data} />
      </PageHeader>
      {!overview ? (
        <NoStudent data={data} />
      ) : overview.assignments.length ? (
        <div className="parent-assignment-list">
          {overview.assignments.map((item) => {
            const status = statusFor(item);
            return (
              <Card
                className="parent-assignment-card"
                key={item.id}
                data-notification-target={item.id}
              >
                <div className="parent-assignment-heading">
                  <div>
                    <span
                      className={`feedback-status ${status.toLowerCase().replaceAll(" ", "-")}`}
                    >
                      {data.tr(
                        status,
                        {
                          "In progress": "Đang làm",
                          "Not started": "Chưa bắt đầu",
                          Overdue: "Quá hạn",
                          Submitted: "Đã nộp",
                          Graded: "Đã chấm",
                        }[status],
                      )}
                    </span>
                    <h2>{item.title}</h2>
                    <p>{item.className}</p>
                  </div>
                  <time>
                    {data.tr("Due", "Hạn nộp")} {dateLabel(item.dueDate)}
                  </time>
                </div>
                <p>
                  {item.score !== null
                    ? `${data.tr("Score", "Điểm")}: ${item.score}/${item.totalPoints}`
                    : data.tr("No grade yet", "Chưa có điểm")}
                </p>
                {item.feedback && (
                  <p className="parent-assignment-feedback">
                    <b>
                      {data.tr("Teacher feedback:", "Nhận xét của giáo viên:")}
                    </b>{" "}
                    {item.feedback}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <Empty title={data.tr("No assignments yet", "Chưa có bài tập")}>
            {data.tr(
              "Assignments from approved classes will appear here.",
              "Bài tập từ các lớp đã được duyệt sẽ hiển thị tại đây.",
            )}
          </Empty>
        </Card>
      )}
    </>
  );
}
function ParentGoals({ data }) {
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!form) return;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setForm(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [form]);
  const save = async (event) => {
    event.preventDefault();
    if (!form.title.trim() || !form.target.trim()) {
      setError(
        data.tr("Enter a title and target.", "Vui lòng nhập tên và mục tiêu."),
      );
      return;
    }
    if (form.deadline && form.deadline < tomorrow()) {
      setError(
        data.tr(
          "Choose a future deadline.",
          "Vui lòng chọn hạn chót trong tương lai.",
        ),
      );
      return;
    }
    const result = await data.saveParentGoal(data.activeEmail, form);
    if (result.error) {
      setError(
        data.preferences.language === "VI"
          ? parentErrorVi[result.error] || result.error
          : result.error,
      );
      return;
    }
    setError("");
    setNotice(data.tr("Learning goal saved.", "Đã lưu mục tiêu học tập."));
    setForm(null);
  };
  return (
    <>
      <PageHeader
        eyebrow={data.t("parentWorkspace")}
        title={data.tr("Learning goals", "Mục tiêu học tập")}
        description={data.tr(
          "Set supportive targets and follow their progress.",
          "Đặt mục tiêu hỗ trợ và theo dõi tiến độ.",
        )}
      >
        <StudentSwitcher data={data} />
      </PageHeader>
      {!data.overview ? (
        <NoStudent data={data} />
      ) : (
        <>
          <div className="parent-goals-toolbar">
            <h2>
              {data.tr("Goals for", "Mục tiêu của")}{" "}
              {data.overview.student.name}
            </h2>
            <Button
              onClick={() => {
                setForm({
                  title: "",
                  description: "",
                  target: "",
                  deadline: "",
                  progress: 0,
                });
                setError("");
                setNotice("");
              }}
            >
              + {data.tr("Create learning goal", "Tạo mục tiêu học tập")}
            </Button>
          </div>
          {notice && (
            <p role="status" className="form-success">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          {form && (
            <div
              className="editor-modal-backdrop"
              role="dialog"
              aria-modal="true"
              aria-labelledby="parent-goal-modal-title"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setForm(null);
              }}
            >
              <Card className="parent-goal-form-card editor-modal-window">
                <div className="editor-modal-header">
                  <h2 id="parent-goal-modal-title">
                    {data.tr(
                      form.id ? "Edit learning goal" : "Create learning goal",
                      form.id
                        ? "Chỉnh sửa mục tiêu học tập"
                        : "Tạo mục tiêu học tập",
                    )}
                  </h2>
                  <button
                    className="editor-modal-close"
                    type="button"
                    aria-label={data.tr("Close", "Đóng")}
                    onClick={() => setForm(null)}
                  >
                    ×
                  </button>
                </div>
                <form className="editor-modal-form" onSubmit={save}>
                  <div className="editor-modal-body">
                    <label>
                      {data.tr("Title", "Tên mục tiêu")}
                      <input
                        value={form.title}
                        onChange={(e) =>
                          setForm({ ...form, title: e.target.value })
                        }
                        maxLength={160}
                        required
                      />
                    </label>
                    <label>
                      {data.tr("Description", "Mô tả")}
                      <textarea
                        rows={2}
                        value={form.description}
                        onChange={(e) =>
                          setForm({ ...form, description: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      {data.tr("Target", "Kết quả cần đạt")}
                      <input
                        value={form.target}
                        onChange={(e) =>
                          setForm({ ...form, target: e.target.value })
                        }
                        maxLength={200}
                        required
                      />
                    </label>
                    <label>
                      {data.tr(
                        "Deadline (future date)",
                        "Hạn chót (ngày trong tương lai)",
                      )}
                      <input
                        type="date"
                        min={tomorrow()}
                        value={form.deadline}
                        onChange={(e) =>
                          setForm({ ...form, deadline: e.target.value })
                        }
                      />
                    </label>
                    {error && (
                      <p className="form-error" role="alert">
                        {error}
                      </p>
                    )}
                  </div>
                  <div className="assignment-form-actions editor-modal-footer">
                    <Button type="submit">
                      {data.tr("Save goal", "Lưu mục tiêu")}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setForm(null)}
                    >
                      {data.tr("Cancel", "Hủy")}
                    </Button>
                  </div>
                </form>
              </Card>
            </div>
          )}
          {data.goals.length ? (
            <div className="parent-goal-list">
              {data.goals.map((goal) => (
                <Card
                  className="parent-goal-card"
                  key={goal.id}
                  data-notification-target={goal.id}
                >
                  <div className="parent-assignment-heading">
                    <h3>{goal.title}</h3>
                    <span className={`goal-status ${goal.status}`}>
                      {data.tr(
                        goal.status,
                        {
                          "in-progress": "Đang thực hiện",
                          completed: "Hoàn thành",
                          overdue: "Quá hạn",
                          "not-started": "Chưa bắt đầu",
                        }[goal.status],
                      )}
                    </span>
                  </div>
                  {goal.description && <p>{goal.description}</p>}
                  <p>
                    <b>{data.tr("Target:", "Mục tiêu:")}</b> {goal.target}
                  </p>
                  {goal.deadline && (
                    <p>
                      {data.tr("Due", "Hạn chót")}:{" "}
                      {dateLabel(`${goal.deadline}T00:00:00`)}
                    </p>
                  )}
                  <ProgressBar value={goal.progress} />
                  <div className="parent-goal-actions">
                    <Button
                      variant="secondary"
                      onClick={async () => {
                        setForm({ ...goal });
                        setError("");
                      }}
                    >
                      {" "}
                      {data.tr("Edit", "Chỉnh sửa")}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        if (
                          window.confirm(
                            data.tr("Delete this goal?", "Xóa mục tiêu này?"),
                          )
                        )
                          await data.deleteParentGoal(data.activeEmail, goal.id);
                      }}
                    >
                      {data.tr("Delete", "Xóa")}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            !form && (
              <Card>
                <Empty
                  title={data.tr(
                    "No learning goals yet",
                    "Chưa có mục tiêu học tập",
                  )}
                >
                  {data.tr(
                    "Create a goal to support the student’s next steps.",
                    "Tạo mục tiêu để hỗ trợ chặng học tập tiếp theo của học sinh.",
                  )}
                </Empty>
              </Card>
            )
          )}
        </>
      )}
    </>
  );
}
export function ParentOverviewPage() {
  const data = useParentData();
  return <ParentOverview data={data} />;
}
export function ParentConnectionsPage() {
  const data = useParentData();
  return <ParentConnections data={data} />;
}
export function ParentProgressPage() {
  const data = useParentData();
  return <ParentProgress data={data} />;
}
export function ParentAssignmentsPage() {
  const data = useParentData();
  return <ParentAssignments data={data} />;
}
export function ParentGoalsPage() {
  const data = useParentData();
  return <ParentGoals data={data} />;
}
