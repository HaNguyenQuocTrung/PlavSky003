import { useEffect, useMemo, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
import { getStoredAccounts, useDemo } from "../context/DemoContext";
import { getAssignableQuestions } from "../data/adminData";
import { useUiText } from "../context/SettingsContext";

const questionTypes = ["Multiple Choice", "True / False", "Short Answer"];
const difficultyLabels = {
  in_progress: "In Progress",
  submitted: "Submitted",
  graded: "Graded",
};

function validDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function normalizeSubmissionHistory(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((entry) => entry && typeof entry === "object" && !Array.isArray(entry)).map((entry) => ({
    ...entry,
    grade: entry.grade && typeof entry.grade === "object" ? entry.grade : null,
    createdAt: validDate(entry.createdAt || entry.gradedAt) ? (entry.createdAt || entry.gradedAt) : null,
  }));
}

function displayHistoryDate(value) {
  const date = validDate(value);
  return date ? date.toLocaleString() : "";
}

function localDateTimeValue(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function initialAssignment() {
  const now = new Date();
  const due = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return {
    classId: "",
    title: "",
    instructions: "",
    startDate: localDateTimeValue(now),
    dueDate: localDateTimeValue(due),
    allowLateSubmissions: false,
    questionSelections: [],
  };
}

function currentLocalDateTime() {
  return localDateTimeValue(new Date()).slice(0, 16);
}

function AssignmentForm({
  classes,
  activeQuestions,
  initialValue,
  hasSubmissions = false,
  onSave,
  onCancel,
}) {
  const t = useUiText();
  const [form, setForm] = useState(() => {
    if (!initialValue) return initialAssignment();
    return {
      classId: initialValue.classId,
      title: initialValue.title,
      instructions: initialValue.instructions,
      startDate: localDateTimeValue(initialValue.startDate),
      dueDate: localDateTimeValue(initialValue.dueDate),
      allowLateSubmissions: initialValue.allowLateSubmissions === true,
      questionSelections: initialValue.questions.map((question) => ({
        questionId: question.questionId,
        points: question.points,
        snapshot: question,
      })),
    };
  });
  const [error, setError] = useState("");
  const totalPoints = form.questionSelections.reduce(
    (total, selection) => total + (Number(selection.points) || 0),
    0,
  );
  const existingSnapshots = new Map(
    form.questionSelections
      .filter((selection) => selection.snapshot)
      .map((selection) => [selection.questionId, selection.snapshot]),
  );
  const questions = [
    ...activeQuestions.map((question) => ({ ...question, isArchived: false })),
    ...[...existingSnapshots.values()]
      .filter(
        (question) =>
          !activeQuestions.some((active) => active.id === question.questionId),
      )
      .map((question) => ({
        ...question,
        id: question.questionId,
        isArchived: true,
      })),
  ];
  const toggleQuestion = (question, checked) => {
    setForm((current) => {
      const currentSelection = current.questionSelections.find(
        (selection) => selection.questionId === question.id,
      );
      if (checked && currentSelection) return current;
      if (checked) {
        return {
          ...current,
          questionSelections: [
            ...current.questionSelections,
            {
              questionId: question.id,
              points: 1,
              ...(question.isArchived ? { snapshot: question } : {}),
            },
          ],
        };
      }
      return {
        ...current,
        questionSelections: current.questionSelections.filter(
          (selection) => selection.questionId !== question.id,
        ),
      };
    });
  };
  const save = async (event) => {
    event.preventDefault();
    setError("");
    if (!initialValue && form.dueDate && form.dueDate < currentLocalDateTime()) {
      setError(t("The due date and time cannot be in the past.", "Ngày và giờ đến hạn không được ở trong quá khứ."));
      return;
    }
    const result = await onSave({
      ...form,
      questionSelections: form.questionSelections.map(
        ({ questionId, points }) => ({
          questionId,
          points: Number(points),
        }),
      ),
    });
    if (result?.error) setError(result.error);
  };
  const selectedQuestions = form.questionSelections
    .map((selection) => {
      const question =
        questions.find((item) => item.id === selection.questionId) ||
        existingSnapshots.get(selection.questionId);
      return question ? { ...question, points: selection.points } : null;
    })
    .filter(Boolean);

  return (
    <div className="editor-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="assignment-editor-title" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel?.(); }}>
    <Card className="assignment-editor editor-modal-window">
      <div className="editor-modal-header">
        <h2 id="assignment-editor-title">{initialValue ? t("Edit assignment", "Chỉnh sửa bài tập") : t("Create assignment draft", "Tạo bản nháp bài tập")}</h2>
        <button className="editor-modal-close" type="button" aria-label={t("Close", "Đóng")} onClick={onCancel}>×</button>
      </div>
      <form className="editor-modal-form" onSubmit={save} noValidate>
        <div className="editor-modal-body assignment-form-body">
        <div className="assignment-form-grid">
          <label>
            {t("Class", "Lớp học")}
            <select
              value={form.classId}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  classId: event.target.value,
                }))
              }
              required
            >
              <option value="">{t("Choose a class", "Chọn lớp học")}</option>
              {classes
                .filter(
                  (classroom) =>
                    initialValue || classroom.status === "active",
                )
                .map((classroom) => (
                <option key={classroom.id} value={classroom.id}>
                  {classroom.name} · {classroom.subject}
                  {classroom.status === "archived" ? " (Archived)" : ""}
                </option>
                ))}
            </select>
          </label>
          <label>
            {t("Assignment title", "Tên bài tập")}
            <input
              value={form.title}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  title: event.target.value,
                }))
              }
              maxLength={160}
              required
            />
          </label>
          <label>
            {t("Start date and time", "Ngày và giờ bắt đầu")}
            <input
              type="datetime-local"
              value={form.startDate}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  startDate: event.target.value,
                }))
              }
              required
            />
          </label>
          <label>
            {t("Due date and time", "Ngày và giờ đến hạn")}
            <input
              type="datetime-local"
              min={currentLocalDateTime()}
              value={form.dueDate}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  dueDate: event.target.value,
                }))
              }
              required
            />
          </label>
        </div>
        <label>
          {t("Instructions", "Hướng dẫn")}
          <textarea
            rows={3}
            maxLength={5000}
            value={form.instructions}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                instructions: event.target.value,
              }))
            }
            required
          />
        </label>
        <label className="assignment-late-toggle">
          <input
            type="checkbox"
            checked={form.allowLateSubmissions}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                allowLateSubmissions: event.target.checked,
              }))
            }
          />
          {t("Allow submissions after the due date", "Cho phép nộp bài sau hạn")}
        </label>
        {hasSubmissions && <p className="assignment-lock-note">{t("Students have submitted this assignment. Question selection and point values are locked; assignment details can still be updated.", "Học sinh đã nộp bài. Danh sách câu hỏi và điểm số đã khóa; bạn vẫn có thể cập nhật thông tin bài tập.")}</p>}
        <fieldset className="assignment-question-picker" disabled={hasSubmissions}>
          <legend>{t("Select active Question Bank questions", "Chọn câu hỏi đang hoạt động trong ngân hàng câu hỏi")}</legend>
          {questions.length === 0 ? (
            <p className="muted">
              {t("No active questions are available. Add questions in the Question Bank first.", "Chưa có câu hỏi đang hoạt động. Hãy thêm câu hỏi vào Ngân hàng câu hỏi trước.")}
            </p>
          ) : (
            questions.map((question) => {
              const selected = form.questionSelections.find(
                (item) => item.questionId === question.id,
              );
              return (
                <div className="assignment-question-row" key={question.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={Boolean(selected)}
                      disabled={question.isArchived && !selected}
                      onChange={(event) =>
                        toggleQuestion(question, event.target.checked)
                      }
                    />
                    <span>
                      <b>{question.question}</b>
                      <small>
                        {question.type} · {question.subject} · {question.topic}
                        {question.isArchived ? " · Archived (existing assignment item)" : ""}
                      </small>
                    </span>
                  </label>
                  {selected && (
                    <label className="assignment-points">
                      {t("Points", "Điểm")}
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={selected.points}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            questionSelections:
                              current.questionSelections.map((item) =>
                                item.questionId === question.id
                                  ? { ...item, points: event.target.value }
                                  : item,
                              ),
                          }))
                        }
                      />
                    </label>
                  )}
                </div>
              );
            })
          )}
        </fieldset>
        <div className="assignment-preview">
          <span className="eyebrow">{t("PREVIEW BEFORE PUBLISHING", "XEM TRƯỚC KHI ĐĂNG")}</span>
          <div className="assignment-preview-summary">
            <h3>{form.title.trim() || t("Assignment title", "Tên bài tập")}</h3>
            <p>{form.instructions.trim() || t("Assignment instructions", "Hướng dẫn bài tập")}</p>
            <p>
              {classes.find((classroom) => classroom.id === form.classId)?.name ||
                t("No class selected", "Chưa chọn lớp")}
              {" · "}
              {selectedQuestions.length} question
              {selectedQuestions.length === 1 ? "" : "s"}
              {" · "}
              {totalPoints} points
            </p>
          </div>
          {selectedQuestions.map((question, index) => (
            <div className="assignment-preview-question" key={question.id || question.questionId}>
              <b>{index + 1}. {question.question}</b>
              <small>{question.type} · {question.points} points</small>
              {question.choices?.length > 0 && (
                <ul>
                  {question.choices.map((choice, choiceIndex) => (
                    <li key={`${question.id || question.questionId}:${choiceIndex}`}>
                      {choice}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        </div>
        <div className="assignment-form-actions editor-modal-footer">
          <Button type="submit">{initialValue ? t("Save changes", "Lưu thay đổi") : t("Save draft", "Lưu bản nháp")}</Button>
          {onCancel && (
            <Button type="button" variant="secondary" onClick={onCancel}>
              {t("Cancel", "Hủy")}
            </Button>
          )}
        </div>
      </form>
    </Card>
    </div>
  );
}

function AssignmentCard({
  assignment,
  submission,
  onEdit,
  onPublish,
  onArchive,
  teacher,
  submissions,
}) {
  const t = useUiText();
  const due = validDate(assignment.dueDate);
  const late = due ? Date.now() > due.getTime() : false;
  const isOverdue = teacher === false && !submission && late;
  const studentStatus = submission
    ? difficultyLabels[submission.status]
    : isOverdue
      ? "Overdue"
      : "Not Started";
  return (
    <Card className="assignment-card" data-notification-target={assignment.id}>
      <div className="assignment-card-header">
        <div>
          <span className={`feedback-status ${assignment.status === "published" ? "resolved" : assignment.status === "archived" ? "closed" : ""}`}>
            {teacher ? t(assignment.status, ({ draft: "Bản nháp", published: "Đã đăng", archived: "Đã lưu trữ" })[assignment.status] || assignment.status) : t(studentStatus, ({ "Not Started": "Chưa bắt đầu", "In Progress": "Đang thực hiện", Submitted: "Đã nộp", Graded: "Đã chấm", Overdue: "Quá hạn" })[studentStatus])}
          </span>
          <h2>{assignment.title}</h2>
        </div>
        <span className="badge">{assignment.totalPoints} points</span>
      </div>
      <p className="assignment-card-class">{assignment.className}</p>
      <p>{assignment.instructions}</p>
      <div className="assignment-card-meta">
        <span>{assignment.questions.length} {t("questions", "câu hỏi")}</span>
        {teacher && submissions && (
          <span>{submissions.length} submission{submissions.length === 1 ? "" : "s"}</span>
        )}
        <span>{due ? `${t("Due", "Hạn nộp") } ${due.toLocaleString()}` : t("No due date set", "Chưa đặt hạn nộp")}</span>
        {assignment.allowLateSubmissions && <span>{t("Late submissions allowed", "Cho phép nộp muộn")}</span>}
      </div>
      {teacher ? (
        <div className="assignment-card-actions">
          {assignment.status !== "archived" && (
            <Button type="button" variant="secondary" onClick={() => onEdit(assignment)}>
              {t("Edit", "Chỉnh sửa")}
            </Button>
          )}
          {assignment.status === "draft" && (
            <Button type="button" onClick={() => onPublish(assignment)}>
              {t("Publish", "Đăng bài")}
            </Button>
          )}
          {assignment.status !== "archived" && (
            <Button type="button" variant="secondary" onClick={() => onArchive(assignment)}>
              {t("Archive", "Lưu trữ")}
            </Button>
          )}
          {assignment.status !== "draft" && (
            <Button to={`/assignments/${assignment.id}/submissions`} variant="secondary">
              {t("Review submissions", "Xem bài đã nộp")}
            </Button>
          )}
        </div>
      ) : (
        <div className="assignment-card-actions">
          {isOverdue && !assignment.allowLateSubmissions ? (
            <span className="feedback-status closed">{t("Deadline passed", "Đã quá hạn")}</span>
          ) : (
            <Button to={`/assignments/${assignment.id}`} variant="secondary">
              {submission?.status === "graded"
                ? t("View result", "Xem kết quả")
                : submission?.status === "submitted"
                  ? t("View submission", "Xem bài đã nộp")
                  : submission?.status === "in_progress"
                    ? t("Continue", "Tiếp tục")
                    : t("Open assignment", "Mở bài tập")}
            </Button>
          )}
          {submission?.score !== null &&
            submission?.score !== undefined && (
              <span className="assignment-score">
                {t("Score", "Điểm")} {submission.score}/{submission.totalPoints}
              </span>
            )}
        </div>
      )}
    </Card>
  );
}

export function TeacherAssignments() {
  const t = useUiText();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    state,
    persistenceStatus,
    persistenceError,
    retryWorkspaceLoad,
    getAssignmentsForCurrentUser,
    getTeacherAssignmentSubmissions,
    createAssignment,
    updateAssignment,
    publishAssignment,
    archiveAssignment,
  } = useDemo();
  const [editing, setEditing] = useState(undefined);
  const [message, setMessage] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  useEffect(() => {
    if (location.state?.gradingSaved) {
      setMessage(t("Grading saved.", "Đã lưu chấm điểm."));
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.pathname, location.state, navigate, t]);
  if (!state.authenticated || state.profile.role !== "Teacher")
    return <Navigate to="/dashboard" replace />;
  const email = state.profile.email.trim().toLowerCase();
  const classes = (Array.isArray(state.classrooms) ? state.classrooms : [])
    .filter((classroom) => classroom.teacherEmail === email);
  const activeQuestions = getAssignableQuestions(state);
  const assignments = getAssignmentsForCurrentUser()
    .filter((assignment) =>
      statusFilter === "All" ? true : assignment.status === statusFilter,
    )
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  const save = async (details) => {
    const result = await (editing?.id
      ? updateAssignment(editing.id, details)
      : createAssignment(details));
    if (result.success) {
      setEditing(undefined);
      setMessage(
        editing?.id ? t("Assignment changes saved.", "Đã lưu thay đổi bài tập.") : t("Draft saved. Review the preview before publishing.", "Đã lưu bản nháp. Hãy xem trước nội dung trước khi đăng."),
      );
    }
    return result;
  };
  const publish = async (assignment) => {
    if (!window.confirm(`${t("Publish", "Đăng bài")} “${assignment.title}” ${t("to", "cho lớp")} ${assignment.className}?`))
      return;
    const result = await publishAssignment(assignment.id);
    setMessage(result.error || t("Assignment published.", "Đã đăng bài tập."));
  };
  const archive = async (assignment) => {
    if (!window.confirm(`${t("Archive", "Lưu trữ")} “${assignment.title}”? ${t("Students will no longer be able to start it.", "Học sinh sẽ không thể bắt đầu bài tập này nữa.")}`))
      return;
    const result = await archiveAssignment(assignment.id);
    setMessage(result.error || t("Assignment archived.", "Đã lưu trữ bài tập."));
  };
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">{t("TEACHER WORKSPACE", "KHÔNG GIAN GIÁO VIÊN")}</span>
          <h1>{t("Assignments", "Bài tập")}</h1>
          <p>{t("Create and manage assignments for classes you own.", "Tạo và quản lý bài tập cho các lớp của bạn.")}</p>
        </div>
        {editing === undefined && (
          <Button
            onClick={() => {
              setMessage("");
              setEditing(null);
            }}
            disabled={!classes.some((classroom) => classroom.status === "active")}
          >
            {t("Create assignment", "Tạo bài tập")}
          </Button>
        )}
      </div>
      {persistenceStatus !== "ready" && (
        <p className="form-error" role="status">
          {persistenceError?.message || `Assignment storage is ${persistenceStatus}. Changes are unavailable until it is ready.`}
          {persistenceStatus === "blocked" && <Button type="button" variant="secondary" onClick={retryWorkspaceLoad}>{t("Retry", "Thử lại")}</Button>}
        </p>
      )}
      {message && <p className="form-success" role="status">{message}</p>}
      {editing !== undefined && (
        <AssignmentForm
          key={editing?.id || "new"}
          classes={classes}
          activeQuestions={activeQuestions}
          initialValue={editing}
          hasSubmissions={Boolean(editing?.id && getTeacherAssignmentSubmissions(editing.id).length)}
          onSave={save}
          onCancel={() => setEditing(undefined)}
        />
      )}
      <div className="assignment-list-heading">
        <h2>{t("Your assignments", "Bài tập của bạn")}</h2>
        <label>
          {t("Status", "Trạng thái")}
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="All">{t("All", "Tất cả")}</option>
            <option value="draft">{t("Draft", "Bản nháp")}</option>
            <option value="published">{t("Published", "Đã đăng")}</option>
            <option value="archived">{t("Archived", "Đã lưu trữ")}</option>
          </select>
        </label>
      </div>
      {assignments.length === 0 ? (
        <Card>
          <Empty title={t("No assignments yet", "Chưa có bài tập") }>
            {classes.length
              ? t("Create a draft and add active Question Bank questions.", "Tạo bản nháp và thêm câu hỏi đang hoạt động từ Ngân hàng câu hỏi.")
              : t("Create an active class before setting up an assignment.", "Tạo lớp đang hoạt động trước khi thiết lập bài tập.")}
          </Empty>
        </Card>
      ) : (
        <div className="assignment-list">
          {assignments.map((assignment) => {
            const submissions = getTeacherAssignmentSubmissions(assignment.id);
            return (
              <AssignmentCard
                key={assignment.id}
                assignment={assignment}
                teacher
                onEdit={(item) => {
                  setMessage("");
                  setEditing(item);
                }}
                onPublish={publish}
                onArchive={archive}
                submissions={submissions}
              />
            );
          })}
        </div>
      )}
    </>
  );
}

const studentBuckets = [
  "Not Started",
  "In Progress",
  "Submitted",
  "Graded",
  "Overdue",
];

export function StudentAssignments() {
  const t = useUiText();
  const {
    state,
    getAssignmentsForCurrentUser,
    getStudentAssignmentSubmission,
  } = useDemo();
  const [bucket, setBucket] = useState("Not Started");
  if (!state.authenticated || state.profile.role !== "Student")
    return <Navigate to="/dashboard" replace />;
  const assignments = getAssignmentsForCurrentUser().map((assignment) => {
    const submission = getStudentAssignmentSubmission(assignment.id);
    const dueDate = validDate(assignment.dueDate);
    const overdue = !submission && dueDate && Date.now() > dueDate.getTime();
    const status = submission
      ? difficultyLabels[submission.status]
      : overdue
        ? "Overdue"
        : "Not Started";
    return { assignment, submission, status };
  });
  const visible = assignments.filter((item) => item.status === bucket);
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">{t("YOUR CLASSROOMS", "LỚP HỌC CỦA BẠN")}</span>
          <h1>{t("Assignments", "Bài tập")}</h1>
          <p>{t("View work from classes where your membership is approved.", "Xem bài tập từ các lớp mà bạn đã được duyệt tham gia.")}</p>
        </div>
      </div>
      <div className="assignment-buckets" role="tablist" aria-label={t("Assignment status", "Trạng thái bài tập")}>
        {studentBuckets.map((item) => (
          <button
            type="button"
            key={item}
            role="tab"
            aria-selected={bucket === item}
            className={bucket === item ? "active" : ""}
            onClick={() => setBucket(item)}
          >
            {item}
            <span>{assignments.filter((entry) => entry.status === item).length}</span>
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <Card>
          <Empty title={`No ${bucket.toLowerCase()} assignments`}>
            Published assignments for your approved classes will appear here.
          </Empty>
        </Card>
      ) : (
        <div className="assignment-list">
          {visible.map(({ assignment, submission }) => (
            <AssignmentCard
              key={assignment.id}
              assignment={assignment}
              submission={submission}
              teacher={false}
            />
          ))}
        </div>
      )}
    </>
  );
}

function AssignmentQuestion({ question, value, onChange, disabled }) {
  return (
    <Card className="assignment-response-card">
      <div className="assignment-question-number">
        <span>{question.type}</span>
        <b>{question.points} points</b>
      </div>
      <h2>{question.question}</h2>
      {question.type === "Multiple Choice" ? (
        <div className="assignment-response-choices">
          {question.choices.map((choice, index) => (
            <label key={`${question.questionId}:${index}`}>
              <input
                type="radio"
                name={question.questionId}
                value={choice}
                checked={value === choice}
                disabled={disabled}
                onChange={() => onChange(question.questionId, choice)}
              />
              {choice}
            </label>
          ))}
        </div>
      ) : question.type === "True / False" ? (
        <div className="assignment-response-choices">
          {["True", "False"].map((choice) => (
            <label key={choice}>
              <input
                type="radio"
                name={question.questionId}
                value={choice}
                checked={value === choice}
                disabled={disabled}
                onChange={() => onChange(question.questionId, choice)}
              />
              {choice}
            </label>
          ))}
        </div>
      ) : (
        <label>
          Your answer
          <textarea
            rows={3}
            maxLength={5000}
            value={value || ""}
            disabled={disabled}
            onChange={(event) =>
              onChange(question.questionId, event.target.value)
            }
          />
        </label>
      )}
    </Card>
  );
}

export function StudentAssignmentAttempt() {
  const t = useUiText();
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const {
    state,
    getAssignmentForCurrentUser,
    getStudentAssignmentSubmission,
    startStudentAssignment,
    saveStudentAssignmentProgress,
    submitStudentAssignment,
    loadAssignmentSubmissionHistory,
  } = useDemo();
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const assignment = getAssignmentForCurrentUser(assignmentId);
  const submission = getStudentAssignmentSubmission(assignmentId);
  const [answers, setAnswers] = useState(() => submission?.answers || {});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  useEffect(() => {
    setAnswers(submission?.answers || {});
  }, [submission?.id, submission?.updatedAt]);

  if (!state.authenticated || state.profile.role !== "Student")
    return <Navigate to="/dashboard" replace />;
  if (!assignment) return <Navigate to="/assignments" replace />;
  const startTime = validDate(assignment.startDate);
  const dueTime = validDate(assignment.dueDate);
  const notOpen = startTime && Date.now() < startTime.getTime();
  const pastDue = dueTime && Date.now() > dueTime.getTime();
  const canSubmit = assignment.allowLateSubmissions || !pastDue;
  const submitted = submission && submission.status !== "in_progress";
  const begin = async () => {
    if (starting || submission) return;
    setStarting(true);
    setError("");
    setMessage("");
    try {
      const result = await startStudentAssignment(assignment.id, assignment);
      if (!result?.success) {
        setError(result?.error || t("The assignment could not be started. Please try again.", "Không thể bắt đầu bài tập. Vui lòng thử lại."));
        return;
      }
      setMessage(t("Assignment started. Your progress is saved to your workspace.", "Đã bắt đầu bài tập. Tiến độ được lưu vào không gian học tập."));
    } catch (startError) {
      setError(startError?.message || t("The assignment could not be started. Please try again.", "Không thể bắt đầu bài tập. Vui lòng thử lại."));
    } finally {
      setStarting(false);
    }
  };
  const save = async () => {
    const result = await saveStudentAssignmentProgress(assignment.id, answers);
    setError(result.error || "");
    setMessage(result.error ? "" : t("Progress saved.", "Đã lưu tiến độ."));
  };
  const submit = async () => {
    if (!window.confirm(t("Submit your answers? You cannot edit them afterward.", "Nộp câu trả lời? Bạn sẽ không thể chỉnh sửa sau đó.")))
      return;
    const result = await submitStudentAssignment(assignment.id, answers);
    setError(result.error || "");
    setMessage(result.error ? "" : t("Assignment submitted successfully.", "Đã nộp bài tập thành công."));
  };
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">{assignment.className}</span>
          <h1>{assignment.title}</h1>
          <p>{assignment.instructions}</p>
        </div>
        <Button to="/assignments" variant="secondary">{t("Back to assignments", "Quay lại danh sách bài tập")}</Button>
      </div>
      <Card className="assignment-summary">
        <span>{(Array.isArray(assignment.questions) ? assignment.questions.length : 0)} {t("questions", "câu hỏi")} · {assignment.totalPoints} {t("points", "điểm")}</span>
        <span>{dueTime ? `${t("Due", "Hạn nộp")} ${dueTime.toLocaleString()}` : t("No due date set", "Chưa đặt hạn nộp")}</span>
        <span className={`feedback-status ${submission?.status === "graded" ? "resolved" : ""}`}>
          {submission ? t(difficultyLabels[submission.status], ({ "In Progress": "Đang thực hiện", Submitted: "Đã nộp", Graded: "Đã chấm" })[difficultyLabels[submission.status]]) : t("Not Started", "Chưa bắt đầu")}
        </span>
        {submission?.score !== null && submission?.score !== undefined && (
          <b>{t("Score:", "Điểm:")} {submission.score}/{submission.totalPoints}</b>
        )}
      </Card>
      {assignment.status === "archived" && (
        <p className="form-error" role="status">
          {t("This assignment was archived; existing work is available for review only.", "Bài tập đã được lưu trữ; bạn chỉ có thể xem lại bài làm hiện có.")}
        </p>
      )}
      {notOpen && !submission && (
        <Card><p>{t("This assignment opens", "Bài tập sẽ mở vào")} {startTime.toLocaleString()}.</p></Card>
      )}
      {!submission && !notOpen && assignment.status === "published" && (
        <Card className="assignment-start-card">
          <p>
            {pastDue && !assignment.allowLateSubmissions
              ? t("The deadline has passed and late submissions are not allowed.", "Đã quá hạn và không cho phép nộp muộn.")
              : t("Start when you are ready. Your answers can be saved before submission.", "Bắt đầu khi bạn sẵn sàng. Bạn có thể lưu câu trả lời trước khi nộp.")}
          </p>
          <Button
            onClick={begin}
            disabled={starting || (pastDue && !assignment.allowLateSubmissions)}
            aria-busy={starting}
          >
            {starting ? t("Starting…", "Đang bắt đầu…") : t("Start assignment", "Bắt đầu làm bài")}
          </Button>
          {error && <p className="form-error" role="alert">{error}</p>}
          {message && <p role="status">{message}</p>}
        </Card>
      )}
      {submission && (
        <>
          <div className="assignment-response-list">
            {(Array.isArray(submission.questions) ? submission.questions : []).map((question, index) => (
              <div key={question.questionId}>
                <AssignmentQuestion
                  question={question}
                  value={answers[question.questionId] || ""}
                  disabled={submitted || assignment.status === "archived"}
                  onChange={(questionId, answer) =>
                    setAnswers((current) => ({
                      ...current,
                      [questionId]: answer,
                    }))
                  }
                />
                {submission.manualGrades?.[question.questionId] && (
                  <p className="assignment-question-feedback">
                    {submission.manualGrades[question.questionId].score}/
                    {question.points} points
                    {submission.manualGrades[question.questionId].feedback &&
                      ` · ${submission.manualGrades[question.questionId].feedback}`}
                  </p>
                )}
              </div>
            ))}
          </div>
          {submission.feedback && (
            <Card className="assignment-teacher-feedback">
              <h2>{t("Teacher feedback", "Nhận xét của giáo viên")}</h2>
              <p>{submission.feedback}</p>
            </Card>
          )}
          {submission.status === "submitted" || submission.status === "graded" ? <div className="submission-history-panel">
            <Button variant="secondary" onClick={async () => {
              const next = !historyExpanded;
              setHistoryExpanded(next);
              if (!next || submission.historyStatus === "ready") return;
              setHistoryLoading(true); setHistoryError("");
              try {
                const result = await loadAssignmentSubmissionHistory(submission.id);
                if (result?.error) setHistoryError(result.error);
              } catch {
                setHistoryError(t("History could not be loaded. Please retry.", "Không thể tải lịch sử. Vui lòng thử lại."));
              } finally { setHistoryLoading(false); }
            }}>{historyExpanded ? t("Hide submission history", "Ẩn lịch sử bài nộp") : t("View submission history", "Xem lịch sử bài nộp")}</Button>
            {historyExpanded && (historyLoading ? <p role="status">{t("Loading history…", "Đang tải lịch sử…")}</p> : historyError ? <p className="form-error" role="alert">{historyError} <Button variant="secondary" onClick={async () => { setHistoryLoading(true); setHistoryError(""); try { const result = await loadAssignmentSubmissionHistory(submission.id); if (result?.error) setHistoryError(result.error); } catch { setHistoryError(t("History could not be loaded. Please retry.", "Không thể tải lịch sử. Vui lòng thử lại.")); } finally { setHistoryLoading(false); } }}>{t("Retry", "Thử lại")}</Button></p> : submission.historyStatus === "ready" ? normalizeSubmissionHistory(submission.history).length ? <Card className="assignment-teacher-feedback"><h2>{t("Submission and grading history", "Lịch sử nộp bài và chấm điểm")}</h2>{normalizeSubmissionHistory(submission.history).map((entry, index) => <p key={`${entry.createdAt || index}:${entry.event || entry.type || index}`}>{entry.event === "manual_grade" || entry.type === "manual_override" ? t("Teacher grading", "Giáo viên chấm điểm") : t("Submission update", "Cập nhật bài nộp")}{displayHistoryDate(entry.createdAt) && ` · ${displayHistoryDate(entry.createdAt)}`}{entry.grade && Number.isFinite(entry.grade.earned) && Number.isFinite(entry.grade.possible) && ` · ${entry.grade.earned}/${entry.grade.possible}`}</p>)}</Card> : <p>{t("No submission history yet.", "Chưa có lịch sử bài nộp.")}</p> : null)}
          </div> : null}
          {error && <p className="form-error" role="alert">{error}</p>}
          {message && <p className="form-success" role="status">{message}</p>}
          {!submitted && (
            <div className="assignment-form-actions">
              <Button variant="secondary" onClick={save}>{t("Save progress", "Lưu tiến độ")}</Button>
              <Button
                onClick={submit}
                disabled={!canSubmit || assignment.status !== "published"}
              >
                {t("Submit assignment", "Nộp bài tập")}
              </Button>
              {!canSubmit && (
                <span className="form-error">
                  The deadline has passed; late submissions are disabled.
                </span>
              )}
            </div>
          )}
          {submitted && (
            <Card className="assignment-submission-confirmation" role="status">
              <h2>{submission.status === "graded" ? t("Grading complete", "Đã chấm xong") : t("Submission received", "Đã nhận bài nộp")}</h2>
              <p>
                Submitted {displayHistoryDate(submission.submittedAt) || t("Time unavailable", "Không có thời gian") }.
                {submission.status === "submitted"
                  ? " Your short-answer responses are awaiting Teacher review."
                  : " Your result is ready."}
              </p>
              {submission.score !== null && (
                <b>{submission.score} / {submission.totalPoints} points</b>
              )}
            </Card>
          )}
        </>
      )}
    </>
  );
}

export function TeacherAssignmentReview() {
  const t = useUiText();
  const navigate = useNavigate();
  const { assignmentId } = useParams();
  const {
    state,
    getAssignmentForCurrentUser,
    getTeacherAssignmentSubmissions,
    gradeAssignmentSubmission,
    loadAssignmentSubmissionHistory,
  } = useDemo();
  const [gradesBySubmission, setGradesBySubmission] = useState({});
  const [feedbackBySubmission, setFeedbackBySubmission] = useState({});
  const [messages, setMessages] = useState({});
  const [expandedSubmissionId, setExpandedSubmissionId] = useState(null);
  const [historyLoadingId, setHistoryLoadingId] = useState(null);
  const [historyErrors, setHistoryErrors] = useState({});
  const assignment = getAssignmentForCurrentUser(assignmentId);
  if (!state.authenticated || state.profile.role !== "Teacher")
    return <Navigate to="/dashboard" replace />;
  if (!assignment) return <Navigate to="/assignments" replace />;
  const submissionRecords = getTeacherAssignmentSubmissions(assignment.id);
  const submissions = Array.isArray(submissionRecords) ? submissionRecords : [];
  const studentAccounts = getStoredAccounts(state);
  const saveGrade = async (submission, event) => {
    event.preventDefault();
    const submittedGrades = gradesBySubmission[submission.id] || {};
    const grades = Object.fromEntries(
      Object.entries(submittedGrades)
        .filter(([, value]) => value.score !== "" && value.score !== undefined)
        .map(([questionId, value]) => [
          questionId,
          { score: Number(value.score), feedback: value.feedback || "" },
        ]),
    );
    const result = await gradeAssignmentSubmission(
      assignment.id,
      submission.id,
      grades,
      feedbackBySubmission[submission.id] ?? submission.feedback,
    );
    if (result?.error) {
      setMessages((current) => ({ ...current, [submission.id]: result.error }));
      return;
    }
    navigate("/assignments", { replace: true, state: { gradingSaved: true } });
  };
  const toggleSubmissionDetails = async (submission, isExpanded) => {
    setExpandedSubmissionId(isExpanded ? null : submission.id);
    if (isExpanded || submission.historyStatus === "ready") return;
    setHistoryLoadingId(submission.id);
    setHistoryErrors((current) => ({ ...current, [submission.id]: "" }));
    try {
      const result = await loadAssignmentSubmissionHistory(submission.id);
      if (result?.error) setHistoryErrors((current) => ({ ...current, [submission.id]: result.error }));
    } catch {
      setHistoryErrors((current) => ({ ...current, [submission.id]: "Submission history could not be loaded. Please retry." }));
    } finally { setHistoryLoadingId(null); }
  };
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">{assignment.className}</span>
          <h1>{t("Review submissions", "Chấm và xem bài nộp")}</h1>
          <p>{assignment.title} · {assignment.totalPoints} total points</p>
        </div>
        <Button to="/assignments" variant="secondary">{t("Back to assignments", "Quay lại danh sách bài tập")}</Button>
      </div>
      {submissions.length === 0 ? (
        <Card><Empty title={t("No submissions yet", "Chưa có bài nộp")}>{t("Student submissions will appear here.", "Bài nộp của học sinh sẽ hiển thị tại đây.")}</Empty></Card>
      ) : (
        <div className="assignment-list">
          {submissions.map((submission) => {
            const studentEmail = String(submission.studentEmail || "").trim().toLowerCase();
            const studentAccount = studentAccounts.find((account) => String(account.email || "").trim().toLowerCase() === studentEmail);
            const studentProfile = studentAccount?.profile || submission.studentProfile || {};
            const questions = Array.isArray(submission.questions) ? submission.questions : [];
            const historyEntries = normalizeSubmissionHistory(submission.history);
            const showDetails = expandedSubmissionId === submission.id;
            const submissionKey = String(submission.id).replace(/[^a-zA-Z0-9_-]/g, "-");
            const gradeSectionId = `grade-feedback-${submissionKey}`;
            return (
            <Card className="assignment-review-card" key={submission.id} data-notification-target={submission.id}>
              <div className="assignment-card-header">
                <div>
                  <h2>{submission.studentName || studentProfile.displayName || studentProfile.fullName || studentProfile.name || submission.studentEmail || submission.studentSub || t("Student", "Học sinh")}</h2>
                  <span className={`feedback-status ${submission.status === "graded" ? "resolved" : ""}`}>
                    {t(difficultyLabels[submission.status], ({ "In Progress": "Đang thực hiện", Submitted: "Đã nộp", Graded: "Đã chấm" })[difficultyLabels[submission.status]])}
                  </span>
                </div>
                <b>
                  {submission.score === null
                    ? t(`${submission.autoScore} auto points pending manual grading`, `${submission.autoScore} điểm tự động, đang chờ chấm thủ công`)
                    : `${submission.score}/${submission.totalPoints}`}
                </b>
              </div>
              <p>{t("Submitted", "Đã nộp")}: {displayHistoryDate(submission.submittedAt) || t("Time unavailable", "Không có thời gian nộp")}</p>
              {submission.historyStatus === "ready" && historyEntries.length > 0 && (
                <details className="submission-history">
                  <summary>{t("Submission and grading history", "Lịch sử nộp bài và chấm điểm")}</summary>
                  {historyEntries.map((entry, index) => (
                    <p key={`${entry.createdAt || index}:${entry.event || index}`}>
                      <b>{entry.event === "manual_grade" || entry.type === "manual_override" ? t("Grade updated", "Đã cập nhật điểm") : t("Submission saved", "Đã lưu bài nộp")}</b>
                      {displayHistoryDate(entry.createdAt) && ` · ${displayHistoryDate(entry.createdAt)}`}
                      {entry.grade && Number.isFinite(entry.grade.earned) && Number.isFinite(entry.grade.possible) && ` · ${entry.grade.earned}/${entry.grade.possible}`}
                      {entry.grade?.feedback && ` · ${entry.grade.feedback}`}
                    </p>
                  ))}
                </details>
              )}
              <div className="submission-detail-toolbar">
                <button
                  type="button"
                  className="button secondary submission-detail-toggle"
                  aria-expanded={showDetails}
                  onClick={() => toggleSubmissionDetails(submission, showDetails)}
                >
                  {showDetails ? t("Hide submission details", "Ẩn chi tiết bài nộp") : t("View submission details", "Xem chi tiết bài nộp")}
                </button>
              </div>
              {showDetails && (
                <section className="submission-detail" aria-label={t("Submission details", "Chi tiết bài nộp")}>
                  {historyLoadingId === submission.id && <p role="status">{t("Loading submission history…", "Đang tải lịch sử bài nộp…")}</p>}
                  {historyErrors[submission.id] && <p className="form-error" role="alert">{historyErrors[submission.id]} <button type="button" className="button secondary" onClick={() => toggleSubmissionDetails(submission, false)}>{t("Retry", "Thử lại")}</button></p>}
                  {submission.historyStatus === "ready" && !historyEntries.length && <p>{t("No submission history yet.", "Chưa có lịch sử bài nộp.")}</p>}
                  <div className="submission-detail-overview">
                    <article>
                      <h3>{t("Student information", "Thông tin học sinh")}</h3>
                      <dl>
                        <div><dt>{t("Name", "Họ tên")}</dt><dd>{submission.studentName || studentProfile.name || t("Name unavailable", "Chưa có tên")}</dd></div>
                        <div><dt>Email</dt><dd>{submission.studentEmail || t("Unavailable", "Không có dữ liệu")}</dd></div>
                        <div><dt>{t("Student ID", "Mã học sinh")}</dt><dd>{studentProfile.studentId || t("Not provided", "Chưa cung cấp")}</dd></div>
                        <div><dt>{t("Enrollment year", "Năm nhập học")}</dt><dd>{studentProfile.enrollmentYear || t("Not provided", "Chưa cung cấp")}</dd></div>
                        <div><dt>{t("Learning focus", "Lĩnh vực học tập")}</dt><dd>{studentProfile.learningFocus || t("Not provided", "Chưa cung cấp")}</dd></div>
                      </dl>
                    </article>
                    <article>
                      <h3>{t("Assignment prompt", "Đề bài")}</h3>
                      <p className="submission-assignment-prompt">{assignment.instructions || t("No assignment instructions were provided.", "Bài tập chưa có hướng dẫn.")}</p>
                      <dl>
                        <div><dt>{t("Assignment", "Bài tập")}</dt><dd>{assignment.title}</dd></div>
                        <div><dt>{t("Class", "Lớp học")}</dt><dd>{assignment.className}</dd></div>
                        <div><dt>{t("Due date", "Hạn nộp")}</dt><dd>{displayHistoryDate(assignment.dueDate) || t("Not set", "Chưa thiết lập")}</dd></div>
                        <div><dt>{t("Total points", "Tổng điểm")}</dt><dd>{assignment.totalPoints}</dd></div>
                      </dl>
                    </article>
                  </div>
                  <div className="submission-answers">
                    <h3>{t("Submitted answers", "Câu trả lời đã nộp")}</h3>
                    {questions.length ? questions.map((question, index) => {
                      const answer = submission.answers?.[question.questionId];
                      const hasAnswer = typeof answer === "string" && answer.trim().length > 0;
                      const typeLabel = t(question.type, ({ "Multiple Choice": "Trắc nghiệm", "True / False": "Đúng / Sai", "Short Answer": "Câu trả lời ngắn" })[question.type]);
                      return (
                        <article className="submission-answer" key={question.questionId}>
                          <div className="submission-answer-heading">
                            <b>{t("Question", "Câu hỏi")} {index + 1}. {typeLabel}</b>
                            <span>{question.points} {t("points", "điểm")}</span>
                          </div>
                          <p className="submission-question-prompt">{question.question}</p>
                          {question.choices?.length > 0 && (
                            <ul className="submission-choice-list">
                              {question.choices.map((choice, choiceIndex) => (
                                <li className={answer === choice ? "is-selected" : ""} key={`${question.questionId}-${choiceIndex}`}>
                                  <span>{choice}</span>
                                  {answer === choice && <b>{t("Selected answer", "Đáp án đã chọn")}</b>}
                                </li>
                              ))}
                            </ul>
                          )}
                          <div className="submission-answer-value">
                            <span>{t("Student response", "Câu trả lời của học sinh")}</span>
                            {hasAnswer ? <pre>{answer}</pre> : <p className="submission-empty-answer">{t("No answer was submitted for this question.", "Học sinh chưa nộp câu trả lời cho câu hỏi này.")}</p>}
                          </div>
                        </article>
                      );
                    }) : <p className="submission-empty-answer">{t("No question details are available for this submission.", "Không có thông tin câu hỏi cho bài nộp này.")}</p>}
                  </div>
                  <a className="submission-grade-link" href={`#${gradeSectionId}`}>{t("Continue to Grade & Feedback", "Tiếp tục chấm điểm và phản hồi")} ↓</a>
                </section>
              )}
              {questions.some(
                (question) => question.type === "Short Answer",
              ) && (
                <p className="assignment-grade-progress">
                  {t("Short answers graded", "Câu trả lời ngắn đã chấm")}{" "}
                  {
                    questions.filter(
                      (question) =>
                        question.type === "Short Answer" &&
                        Number.isFinite(
                          submission.manualGrades?.[question.questionId]?.score,
                        ),
                    ).length
                  }{" "}
                  {t("of", "trên tổng số")}{" "}
                  {
                    questions.filter(
                      (question) => question.type === "Short Answer",
                    ).length
                  }
                </p>
              )}
              <div className="submission-grade-section" id={gradeSectionId}>
                <h3>{t("Grade & Feedback", "Chấm điểm và phản hồi")}</h3>
              <form onSubmit={(event) => saveGrade(submission, event)}>
                {questions
                  .filter((question) => question.type === "Short Answer")
                  .map((question) => {
                    const existingGrade =
                      submission.manualGrades?.[question.questionId];
                    const currentGrade =
                      gradesBySubmission[submission.id]?.[question.questionId];
                    return (
                      <div className="assignment-manual-grade" key={question.questionId}>
                        <h3>{question.question}</h3>
                        <p><b>{t("Student answer:", "Câu trả lời của học sinh:")}</b> {submission.answers?.[question.questionId] || t("No answer provided.", "Chưa có câu trả lời.")}</p>
                        <p><b>{t("Accepted answer:", "Đáp án chấp nhận:")}</b> {question.correctAnswer}</p>
                        <label>
                          {t("Mark", "Điểm")} (0–{question.points})
                          <input
                            type="number"
                            min="0"
                            max={question.points}
                            step="0.5"
                            value={currentGrade?.score ?? existingGrade?.score ?? ""}
                            onChange={(event) =>
                              setGradesBySubmission((current) => ({
                                ...current,
                                [submission.id]: {
                                  ...current[submission.id],
                                  [question.questionId]: {
                                    ...current[submission.id]?.[question.questionId],
                                    score: event.target.value,
                                  },
                                },
                              }))
                            }
                          />
                        </label>
                        <label>
                          {t("Question feedback", "Nhận xét cho câu hỏi")}
                          <textarea
                            rows={2}
                            maxLength={2000}
                            value={currentGrade?.feedback ?? existingGrade?.feedback ?? ""}
                            onChange={(event) =>
                              setGradesBySubmission((current) => ({
                                ...current,
                                [submission.id]: {
                                  ...current[submission.id],
                                  [question.questionId]: {
                                    ...current[submission.id]?.[question.questionId],
                                    feedback: event.target.value,
                                  },
                                },
                              }))
                            }
                          />
                        </label>
                      </div>
                    );
                  })}
                <label className="assignment-overall-feedback">
                  {t("Overall feedback", "Nhận xét chung")}
                  <textarea
                    rows={3}
                    maxLength={5000}
                    value={feedbackBySubmission[submission.id] ?? submission.feedback ?? ""}
                    onChange={(event) =>
                      setFeedbackBySubmission((current) => ({
                        ...current,
                        [submission.id]: event.target.value,
                      }))
                    }
                  />
                </label>
                <div className="assignment-review-actions">
                  <Button type="submit">{t("Save grading", "Lưu kết quả chấm")}</Button>
                  {messages[submission.id] && (
                    <span role="status">{messages[submission.id]}</span>
                  )}
                </div>
              </form>
              </div>
            </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
