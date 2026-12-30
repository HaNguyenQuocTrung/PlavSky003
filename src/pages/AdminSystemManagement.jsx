import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
import { useDemo } from "../context/DemoContext";
import { useUiText } from "../context/SettingsContext";

function AdminOnly({ children }) {
  const { state } = useDemo();
  if (!state.authenticated || state.profile?.role !== "Admin")
    return <Navigate to="/dashboard" replace />;
  return children;
}

function Header({ title, description }) {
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

function FilterBar({
  query,
  setQuery,
  status,
  setStatus,
  statuses,
  placeholder,
}) {
  const t = useUiText();
  return (
    <div className="admin-filters">
      <label>
        {t("Search records", "Tìm kiếm dữ liệu")}
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t(
            placeholder,
            {
              "Classroom or Teacher": "Lớp học hoặc giáo viên",
              "Parent or Student email / ID":
                "Email hoặc mã Phụ huynh / Học sinh",
              "Assignment, Teacher, or classroom":
                "Bài tập, giáo viên hoặc lớp học",
            }[placeholder] || placeholder,
          )}
        />
      </label>
      <label>
        {t("Status", "Trạng thái")}
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="All">{t("All", "Tất cả")}</option>
          {statuses.map((item) => (
            <option key={item} value={item}>
              {t(
                item,
                {
                  active: "Đang hoạt động",
                  archived: "Đã lưu trữ",
                  approved: "Đã phê duyệt",
                  pending: "Đang chờ",
                  rejected: "Đã từ chối",
                  disconnected: "Đã ngắt kết nối",
                  draft: "Bản nháp",
                  published: "Đã đăng",
                }[item] || item,
              )}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function AdminClassrooms() {
  const t = useUiText();
  const { state, setAdminClassroomStatus } = useDemo();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [error, setError] = useState("");
  const accounts = Array.isArray(state.accounts) ? state.accounts : [];
  const classrooms = Array.isArray(state.classrooms) ? state.classrooms.filter((item) => item && typeof item === "object") : [];
  const assignments = Array.isArray(state.assignments) ? state.assignments : [];
  const filtered = classrooms.filter((classroom) => {
    const teacher = accounts.find(
      (account) => account.email === classroom.teacherEmail,
    );
    const searchable =
      `${classroom.name} ${classroom.teacherEmail} ${teacher?.profile?.name || ""}`.toLowerCase();
    return (
      searchable.includes(query.trim().toLowerCase()) &&
      (status === "All" || classroom.status === status.toLowerCase())
    );
  });
  const changeStatus = async (classroom) => {
    const archived = classroom.status !== "archived";
    if (
      !window.confirm(
        `${archived ? t("Archive", "Lưu trữ") : t("Restore", "Khôi phục")} “${classroom.name}”? ${t("Existing memberships and assignments will be preserved.", "Thành viên và bài tập hiện có sẽ được giữ nguyên.")}`,
      )
    )
      return;
    const result = await setAdminClassroomStatus(
      classroom.id,
      archived ? "archived" : "active",
    );
    setError(result.error || "");
  };
  return (
    <AdminOnly>
      <Header
        title={t("Classroom management", "Quản lý lớp học")}
        description={t(
          "Inspect all classrooms and preserve their membership and assignment records when archiving or restoring.",
          "Xem các lớp học và bảo toàn thành viên cùng bài tập khi lưu trữ hoặc khôi phục.",
        )}
      />
      <FilterBar
        query={query}
        setQuery={setQuery}
        status={status}
        setStatus={setStatus}
        statuses={["active", "archived"]}
        placeholder="Classroom or Teacher"
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!filtered.length ? (
        <Card>
          <Empty title={t("No classrooms found", "Không tìm thấy lớp học")}>
            {t(
              "Classrooms will appear here when Teachers create them.",
              "Lớp học sẽ xuất hiện tại đây khi giáo viên tạo lớp.",
            )}
          </Empty>
        </Card>
      ) : (
        <div className="admin-record-list">
          {filtered.map((classroom) => {
            const teacher = accounts.find(
              (account) => account.email === classroom.teacherEmail,
            );
            const requests = Array.isArray(classroom.joinRequests)
              ? classroom.joinRequests
              : [];
            const classAssignments = assignments.filter(
              (item) => item.classId === classroom.id,
            );
            return (
              <Card className="admin-record" key={classroom.id}>
                <div className="admin-record-heading">
                  <div>
                    <h2>{classroom.name}</h2>
                    <p>
                      {classroom.subject} · {classroom.gradeLevel}
                    </p>
                  </div>
                  <span className="badge">
                    {t(
                      classroom.status,
                      { active: "Đang hoạt động", archived: "Đã lưu trữ" }[
                        classroom.status
                      ],
                    )}
                  </span>
                </div>
                <p>
                  {t("Teacher:", "Giáo viên:")}{" "}
                  {teacher?.profile?.name ||
                    t("Account unavailable", "Tài khoản không khả dụng")}{" "}
                  · {classroom.teacherEmail}
                </p>
                <p>
                  {(classroom.members || []).length}{" "}
                  {t("enrolled", "đã tham gia")} ·{" "}
                  {requests.filter((item) => item.status === "pending").length}{" "}
                  {t("pending requests", "yêu cầu đang chờ")} ·{" "}
                  {classAssignments.length} {t("assignments", "bài tập")}
                </p>
                <details>
                  <summary>
                    {t("Inspect classroom contents", "Xem nội dung lớp học")}
                  </summary>
                  <div className="admin-detail-list">
                    <div>
                      <dt>{t("Description", "Mô tả")}</dt>
                      <dd>
                        {classroom.description ||
                          t("Unavailable", "Không có dữ liệu")}
                      </dd>
                    </div>
                    <div>
                      <dt>{t("Created", "Ngày tạo")}</dt>
                      <dd>
                        {classroom.createdAt
                          ? new Date(classroom.createdAt).toLocaleString()
                          : t(
                              "Unavailable in existing record",
                              "Không có trong dữ liệu hiện tại",
                            )}
                      </dd>
                    </div>
                  </div>
                  <h3>{t("Enrolled Students", "Học sinh đã tham gia")}</h3>
                  {(classroom.members || []).length ? (
                    (classroom.members || []).map((email) => {
                      const student = accounts.find(
                        (account) => account.email === email,
                      );
                      return (
                        <p key={email}>
                          {student?.profile?.name ||
                            t(
                              "Student account unavailable",
                              "Tài khoản học sinh không khả dụng",
                            )}{" "}
                          · {email}
                        </p>
                      );
                    })
                  ) : (
                    <p className="muted">
                      {t("No enrolled Students.", "Chưa có học sinh tham gia.")}
                    </p>
                  )}
                  <h3>{t("Join requests", "Yêu cầu tham gia")}</h3>
                  {requests.length ? (
                    requests.map((request) => (
                      <p key={request.id}>
                        {request.studentEmail} ·{" "}
                        {t(
                          request.status,
                          {
                            pending: "Đang chờ",
                            approved: "Đã duyệt",
                            rejected: "Đã từ chối",
                          }[request.status],
                        )}
                        {request.requestedAt
                          ? ` · ${new Date(request.requestedAt).toLocaleString()}`
                          : ""}
                      </p>
                    ))
                  ) : (
                    <p className="muted">
                      {t("No request records.", "Chưa có yêu cầu nào.")}
                    </p>
                  )}
                  <h3>{t("Assignments", "Bài tập")}</h3>
                  {classAssignments.length ? (
                    classAssignments.map((item) => (
                      <p key={item.id}>
                        {item.title} ·{" "}
                        {t(
                          item.status,
                          {
                            draft: "Bản nháp",
                            published: "Đã đăng",
                            archived: "Đã lưu trữ",
                          }[item.status],
                        )}{" "}
                        · {t("due", "hạn")}{" "}
                        {item.dueDate
                          ? new Date(item.dueDate).toLocaleDateString()
                          : t("Unavailable", "Không có dữ liệu")}
                      </p>
                    ))
                  ) : (
                    <p className="muted">
                      {t("No assignments.", "Chưa có bài tập.")}
                    </p>
                  )}
                </details>
                <div className="admin-system-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => changeStatus(classroom)}
                  >
                    {classroom.status === "archived"
                      ? t("Restore classroom", "Khôi phục lớp học")
                      : t("Archive classroom", "Lưu trữ lớp học")}
                  </Button>
                  {error && <span role="alert">{error}</span>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </AdminOnly>
  );
}

export function AdminConnections() {
  const t = useUiText();
  const { state, setAdminConnectionStatus } = useDemo();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [error, setError] = useState("");
  const accounts = Array.isArray(state.accounts) ? state.accounts : [];
  const connections = Array.isArray(state.parentStudentConnections)
    ? state.parentStudentConnections
    : [];
  const filtered = connections.filter(
    (item) =>
      `${item.parentEmail} ${item.studentEmail} ${item.studentId || ""}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (status === "All" || item.status === status),
  );
  const updateStatus = async (connection, nextStatus) => {
    if (nextStatus === connection.status) return;
    if (
      !window.confirm(
        `${t("Change this relationship from", "Thay đổi kết nối này từ")} ${t(connection.status, { pending: "Đang chờ", approved: "Đã duyệt", rejected: "Đã từ chối", disconnected: "Đã ngắt kết nối" }[connection.status])} ${t("to", "thành")} ${t(nextStatus, { pending: "Đang chờ", approved: "Đã duyệt", rejected: "Đã từ chối", disconnected: "Đã ngắt kết nối" }[nextStatus])}? ${t("This administrative action will be recorded.", "Thao tác quản trị này sẽ được ghi nhận.")}`,
      )
    )
      return;
    const result = await setAdminConnectionStatus(connection.id, nextStatus);
    setError(result.error || "");
  };
  return (
    <AdminOnly>
      <Header
        title={t("Parent–Student connections", "Kết nối Phụ huynh–Học sinh")}
        description={t(
          "Inspect relationship status and its recorded changes. Pending requests are never automatically approved.",
          "Theo dõi trạng thái kết nối và lịch sử thay đổi. Yêu cầu đang chờ sẽ không được tự động phê duyệt.",
        )}
      />
      <FilterBar
        query={query}
        setQuery={setQuery}
        status={status}
        setStatus={setStatus}
        statuses={["approved", "pending", "rejected", "disconnected"]}
        placeholder="Parent or Student email / ID"
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!filtered.length ? (
        <Card>
          <Empty title={t("No connection records", "Chưa có yêu cầu kết nối")}>
            {t(
              "Relationship records will appear here.",
              "Các yêu cầu kết nối sẽ hiển thị tại đây.",
            )}
          </Empty>
        </Card>
      ) : (
        <div className="admin-record-list">
          {filtered.map((connection) => {
            const parent = accounts.find(
              (account) => account.email === connection.parentEmail,
            );
            const student = accounts.find(
              (account) => account.email === connection.studentEmail,
            );
            return (
              <Card
                className="admin-record"
                key={connection.id}
                data-notification-target={connection.id}
              >
                <div className="admin-record-heading">
                  <div>
                    <h2>
                      {parent?.profile?.name || t("Parent", "Phụ huynh")} ↔{" "}
                      {student?.profile?.name || t("Student", "Học sinh")}
                    </h2>
                    <p>
                      {connection.parentEmail} · {connection.studentEmail}
                    </p>
                  </div>
                  <span className="badge">
                    {t(
                      connection.status,
                      {
                        approved: "Đã phê duyệt",
                        pending: "Đang chờ",
                        rejected: "Đã từ chối",
                        disconnected: "Đã ngắt kết nối",
                      }[connection.status],
                    )}
                  </span>
                </div>
                <p>
                  {t("Student ID:", "Mã học sinh:")}{" "}
                  {connection.studentId ||
                    student?.profile?.studentId ||
                    t("Unavailable", "Không có dữ liệu")}{" "}
                  · {t("Requested:", "Ngày gửi:")}{" "}
                  {connection.requestedAt
                    ? new Date(connection.requestedAt).toLocaleString()
                    : t("Date unavailable", "Không có ngày")}
                </p>
                <details>
                  <summary>
                    {t("Inspect relationship history", "Xem lịch sử kết nối")}
                  </summary>
                  {(connection.statusHistory || []).length ? (
                    connection.statusHistory.map((entry, index) => (
                      <p key={`${connection.id}:${index}`}>
                        {t(
                          entry.fromStatus,
                          {
                            approved: "Đã phê duyệt",
                            pending: "Đang chờ",
                            rejected: "Đã từ chối",
                            disconnected: "Đã ngắt kết nối",
                          }[entry.fromStatus],
                        )}{" "}
                        →{" "}
                        {t(
                          entry.status,
                          {
                            approved: "Đã phê duyệt",
                            pending: "Đang chờ",
                            rejected: "Đã từ chối",
                            disconnected: "Đã ngắt kết nối",
                          }[entry.status],
                        )}{" "}
                        · {new Date(entry.changedAt).toLocaleString()} ·{" "}
                        {entry.changedBy}
                      </p>
                    ))
                  ) : (
                    <p className="muted">
                      {t(
                        "No administrative status changes are recorded. Earlier relationship history was not retained.",
                        "Chưa ghi nhận thay đổi trạng thái quản trị. Lịch sử trước đây không được lưu.",
                      )}
                    </p>
                  )}
                </details>
                <label className="admin-inline-status">
                  {t(
                    "Change relationship status",
                    "Thay đổi trạng thái kết nối",
                  )}
                  <select
                    value={connection.status}
                    onChange={(event) =>
                      updateStatus(connection, event.target.value)
                    }
                  >
                    {["pending", "approved", "rejected", "disconnected"].map(
                      (item) => (
                        <option key={item} value={item}>
                          {t(
                            item,
                            {
                              pending: "Đang chờ",
                              approved: "Đã phê duyệt",
                              rejected: "Đã từ chối",
                              disconnected: "Đã ngắt kết nối",
                            }[item],
                          )}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              </Card>
            );
          })}
        </div>
      )}
    </AdminOnly>
  );
}

export function AdminAssignments() {
  const t = useUiText();
  const { state, setAdminAssignmentArchived } = useDemo();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [error, setError] = useState("");
  const assignments = Array.isArray(state.assignments) ? state.assignments : [];
  const submissions = Array.isArray(state.assignmentSubmissions)
    ? state.assignmentSubmissions
    : [];
  const accounts = Array.isArray(state.accounts) ? state.accounts : [];
  const classrooms = Array.isArray(state.classrooms) ? state.classrooms : [];
  const filtered = useMemo(
    () =>
      assignments.filter((item) => {
        const teacher = accounts.find(
          (account) => account.email === item.teacherEmail,
        );
        const classroom = classrooms.find(
          (record) => record.id === item.classId,
        );
        const text =
          `${item.title} ${item.teacherEmail} ${teacher?.profile?.name || ""} ${classroom?.name || item.className || ""}`.toLowerCase();
        return (
          text.includes(query.trim().toLowerCase()) &&
          (status === "All" || item.status === status)
        );
      }),
    [accounts, assignments, classrooms, query, status],
  );
  const changeArchived = async (assignment) => {
    const archived = assignment.status !== "archived";
    if (
      !window.confirm(
        `${archived ? t("Archive", "Lưu trữ") : t("Restore", "Khôi phục")} “${assignment.title}”? ${t("Existing submissions and grading records will be preserved.", "Bài nộp và kết quả chấm hiện có sẽ được giữ nguyên.")}`,
      )
    )
      return;
    const result = await setAdminAssignmentArchived(assignment.id, archived);
    setError(result.error || "");
  };
  return (
    <AdminOnly>
      <Header
        title={t("Assignment oversight", "Giám sát bài tập")}
        description={t(
          "Inspect Teacher assignments and submission totals. Published question snapshots and grading records are not editable here.",
          "Theo dõi bài tập và số lượng bài nộp của giáo viên. Bản chụp câu hỏi đã đăng và kết quả chấm không thể chỉnh sửa tại đây.",
        )}
      />
      <FilterBar
        query={query}
        setQuery={setQuery}
        status={status}
        setStatus={setStatus}
        statuses={["draft", "published", "archived"]}
        placeholder="Assignment, Teacher, or classroom"
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!filtered.length ? (
        <Card>
          <Empty title={t("No assignments found", "Không tìm thấy bài tập")}>
            {t(
              "Assignments will appear here when created by Teachers.",
              "Bài tập sẽ xuất hiện tại đây khi giáo viên tạo.",
            )}
          </Empty>
        </Card>
      ) : (
        <div className="admin-record-list">
          {filtered.map((assignment) => {
            const related = submissions.filter(
              (item) => item.assignmentId === assignment.id,
            );
            const teacher = accounts.find(
              (account) => account.email === assignment.teacherEmail,
            );
            const classroom = classrooms.find(
              (item) => item.id === assignment.classId,
            );
            return (
              <Card
                className="admin-record"
                key={assignment.id}
                data-notification-target={assignment.id}
              >
                <div className="admin-record-heading">
                  <div>
                    <h2>{assignment.title}</h2>
                    <p>
                      {classroom?.name ||
                        assignment.className ||
                        t("Class unavailable", "Lớp không khả dụng")}{" "}
                      · {teacher?.profile?.name || assignment.teacherEmail}
                    </p>
                  </div>
                  <span className="badge">
                    {t(
                      assignment.status,
                      {
                        draft: "Bản nháp",
                        published: "Đã đăng",
                        archived: "Đã lưu trữ",
                      }[assignment.status],
                    )}
                  </span>
                </div>
                <p>
                  {t("Due:", "Hạn nộp:")}{" "}
                  {assignment.dueDate
                    ? new Date(assignment.dueDate).toLocaleString()
                    : t("Unavailable", "Không có dữ liệu")}{" "}
                  · {assignment.questions?.length || 0}{" "}
                  {t("questions", "câu hỏi")} · {assignment.totalPoints ?? "—"}{" "}
                  {t("points", "điểm")}
                </p>
                <p>
                  {related.length} {t("submissions", "bài nộp")} ·{" "}
                  {related.filter((item) => item.status === "submitted").length}{" "}
                  {t("awaiting grading", "chờ chấm")} ·{" "}
                  {related.filter((item) => item.status === "graded").length}{" "}
                  {t("graded", "đã chấm")}
                </p>
                <details>
                  <summary>
                    {t(
                      "Inspect assignment and submissions",
                      "Xem bài tập và bài nộp",
                    )}
                  </summary>
                  <p>
                    {assignment.instructions ||
                      t("No instructions recorded.", "Chưa có hướng dẫn.")}
                  </p>
                  {(assignment.questions || []).map((question, index) => (
                    <p key={question.questionId || `${assignment.id}:${index}`}>
                      {index + 1}. {question.question} · {question.points}{" "}
                      points · {question.type}
                    </p>
                  ))}
                  {related.map((submission) => (
                    <p key={submission.id}>
                      {submission.studentEmail} ·{" "}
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
                        : " · score unavailable"}
                      {submission.submittedAt
                        ? ` · ${new Date(submission.submittedAt).toLocaleString()}`
                        : ""}
                    </p>
                  ))}
                </details>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => changeArchived(assignment)}
                >
                  {assignment.status === "archived"
                    ? t("Restore assignment", "Khôi phục bài tập")
                    : t("Archive assignment", "Lưu trữ bài tập")}
                </Button>
              </Card>
            );
          })}
        </div>
      )}
    </AdminOnly>
  );
}

export function AdminActivity() {
  const t = useUiText();
  const { state } = useDemo();
  const entries = Array.isArray(state.adminActivity) ? state.adminActivity : [];
  return (
    <AdminOnly>
      <Header
        title={t("Administrative activity", "Hoạt động quản trị")}
        description={t(
          "Recorded Admin actions from the time activity tracking was introduced.",
          "Các thao tác quản trị được ghi nhận kể từ khi tính năng theo dõi hoạt động được triển khai.",
        )}
      />
      {!entries.length ? (
        <Card>
          <Empty
            title={t(
              "No administrative activity recorded",
              "Chưa có hoạt động quản trị",
            )}
          >
            {t(
              "Past actions are not backfilled.",
              "Các thao tác trước đây không được bổ sung vào lịch sử.",
            )}
          </Empty>
        </Card>
      ) : (
        <div className="admin-record-list">
          {entries.map((entry) => (
            <Card className="admin-record" key={entry.id}>
              <div className="admin-record-heading">
                <h2>{entry.summary}</h2>
                <span className="badge">
                  {t(
                    entry.action,
                    {
                      account_suspended: "Tạm khóa tài khoản",
                      account_reactivated: "Mở khóa tài khoản",
                      classroom_archived: "Lưu trữ lớp học",
                      classroom_restored: "Khôi phục lớp học",
                      relationship_status_changed: "Đổi trạng thái kết nối",
                      "parent.connection.status.changed": "Đổi trạng thái kết nối",
                      assignment_archived: "Lưu trữ bài tập",
                      assignment_restored: "Khôi phục bài tập",
                      feedback_updated: "Cập nhật phản hồi",
                      question_updated: "Cập nhật câu hỏi",
                      question_archived: "Lưu trữ câu hỏi",
                      question_restored: "Khôi phục câu hỏi",
                    }[entry.action],
                  )}
                </span>
              </div>
              <p>
                {t(
                  entry.recordType,
                  {
                    registration_code: "Mã đăng ký",
                    account: "Tài khoản",
                    classroom: "Lớp học",
                    parent_student_connection: "Kết nối Phụ huynh–Học sinh",
                    assignment: "Bài tập",
                    feedback: "Phản hồi",
                    question: "Câu hỏi",
                  }[entry.recordType],
                )}{" "}
                · {entry.recordId}
              </p>
              <small>
                {new Date(entry.timestamp).toLocaleString()} · {entry.actorName}{" "}
                ({entry.actorEmail})
              </small>
            </Card>
          ))}
        </div>
      )}
    </AdminOnly>
  );
}
