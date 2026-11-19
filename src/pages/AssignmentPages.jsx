import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
import { useDemo } from "../context/DemoContext";
import { getAssignableQuestions } from "../data/adminData";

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

function AssignmentForm({
  classes,
  activeQuestions,
  initialValue,
  onSave,
  onCancel,
}) {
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
  const save = (event) => {
    event.preventDefault();
    setError("");
    const result = onSave({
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
    <Card className="assignment-editor">
      <h2>{initialValue ? "Edit assignment" : "Create assignment draft"}</h2>
      <form onSubmit={save} noValidate>
        <div className="assignment-form-grid">
          <label>
            Class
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
              <option value="">Choose a class</option>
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
            Assignment title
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
            Start date and time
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
            Due date and time
            <input
              type="datetime-local"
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
          Instructions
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
          Allow submissions after the due date
        </label>
        <fieldset className="assignment-question-picker">
          <legend>Select active Question Bank questions</legend>
          {questions.length === 0 ? (
            <p className="muted">
              No active questions are available. Add questions in the Question
              Bank first.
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
                      Points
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
          <span className="eyebrow">PREVIEW BEFORE PUBLISHING</span>
          <h3>{form.title.trim() || "Assignment title"}</h3>
          <p>{form.instructions.trim() || "Assignment instructions"}</p>
          <p>
            {classes.find((classroom) => classroom.id === form.classId)?.name ||
              "No class selected"}
            {" · "}
            {selectedQuestions.length} question
            {selectedQuestions.length === 1 ? "" : "s"}
            {" · "}
            {totalPoints} points
          </p>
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
        <div className="assignment-form-actions">
          <Button type="submit">{initialValue ? "Save changes" : "Save draft"}</Button>
          {onCancel && (
            <Button type="button" variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </Card>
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
  const due = validDate(assignment.dueDate);
  const late = due ? Date.now() > due.getTime() : false;
  const isOverdue = teacher === false && !submission && late;
  const studentStatus = submission
    ? difficultyLabels[submission.status]
    : isOverdue
      ? "Overdue"
      : "Not Started";
  return (
    <Card className="assignment-card">
      <div className="assignment-card-header">
        <div>
          <span className={`feedback-status ${assignment.status === "published" ? "resolved" : assignment.status === "archived" ? "closed" : ""}`}>
            {teacher ? assignment.status : studentStatus}
          </span>
          <h2>{assignment.title}</h2>
        </div>
        <span className="badge">{assignment.totalPoints} points</span>
      </div>
      <p className="assignment-card-class">{assignment.className}</p>
      <p>{assignment.instructions}</p>
      <div className="assignment-card-meta">
        <span>{assignment.questions.length} questions</span>
        {teacher && submissions && (
          <span>{submissions.length} submission{submissions.length === 1 ? "" : "s"}</span>
        )}
        <span>{due ? `Due ${due.toLocaleString()}` : "No due date set"}</span>
        {assignment.allowLateSubmissions && <span>Late submissions allowed</span>}
      </div>
      {teacher ? (
        <div className="assignment-card-actions">
          {assignment.status !== "archived" && (
            <Button type="button" variant="secondary" onClick={() => onEdit(assignment)}>
              Edit
            </Button>
          )}
          {assignment.status === "draft" && (
            <Button type="button" onClick={() => onPublish(assignment)}>
              Publish
            </Button>
          )}
          {assignment.status !== "archived" && (
            <Button type="button" variant="ghost" onClick={() => onArchive(assignment)}>
              Archive
            </Button>
          )}
          {assignment.status !== "draft" && (
            <Button to={`/assignments/${assignment.id}/submissions`} variant="secondary">
              Review submissions
            </Button>
          )}
        </div>
      ) : (
        <div className="assignment-card-actions">
          {isOverdue && !assignment.allowLateSubmissions ? (
            <span className="feedback-status closed">Deadline passed</span>
          ) : (
            <Button to={`/assignments/${assignment.id}`} variant="secondary">
              {submission?.status === "graded"
                ? "View result"
                : submission?.status === "submitted"
                  ? "View submission"
                  : submission?.status === "in_progress"
                    ? "Continue"
                    : "Open assignment"}
            </Button>
          )}
          {submission?.score !== null &&
            submission?.score !== undefined && (
              <span className="assignment-score">
                Score {submission.score}/{submission.totalPoints}
              </span>
            )}
        </div>
      )}
    </Card>
  );
}

export function TeacherAssignments() {
  const {
    state,
    persistenceStatus,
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
  const save = (details) => {
    const result = editing?.id
      ? updateAssignment(editing.id, details)
      : createAssignment(details);
    if (result.success) {
      setEditing(result.assignment || editing);
      setMessage(
        editing?.id ? "Assignment changes saved." : "Draft saved. Review the preview before publishing.",
      );
    }
    return result;
  };
  const publish = (assignment) => {
    if (!window.confirm(`Publish "${assignment.title}" to ${assignment.className}?`))
      return;
    const result = publishAssignment(assignment.id);
    setMessage(result.error || "Assignment published.");
  };
  const archive = (assignment) => {
    if (!window.confirm(`Archive "${assignment.title}"? Students will no longer be able to start it.`))
      return;
    const result = archiveAssignment(assignment.id);
    setMessage(result.error || "Assignment archived.");
  };
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">TEACHER WORKSPACE</span>
          <h1>Assignments</h1>
          <p>Create and manage assignments for classes you own.</p>
        </div>
        {editing === undefined && (
          <Button
            onClick={() => {
              setMessage("");
              setEditing(null);
            }}
            disabled={!classes.some((classroom) => classroom.status === "active")}
          >
            Create assignment
          </Button>
        )}
      </div>
      {persistenceStatus !== "ready" && (
        <p className="form-error" role="status">
          Assignment storage is {persistenceStatus}. Changes are unavailable until it is ready.
        </p>
      )}
      {message && <p className="form-success" role="status">{message}</p>}
      {editing !== undefined && (
        <AssignmentForm
          key={editing?.id || "new"}
          classes={classes}
          activeQuestions={activeQuestions}
          initialValue={editing}
          onSave={save}
          onCancel={() => setEditing(undefined)}
        />
      )}
      <div className="assignment-list-heading">
        <h2>Your assignments</h2>
        <label>
          Status
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option>All</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </label>
      </div>
      {assignments.length === 0 ? (
        <Card>
          <Empty title="No assignments yet">
            {classes.length
              ? "Create a draft and add active Question Bank questions."
              : "Create an active class before setting up an assignment."}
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
          <span className="eyebrow">YOUR CLASSROOMS</span>
          <h1>Assignments</h1>
          <p>View work from classes where your membership is approved.</p>
        </div>
      </div>
      <div className="assignment-buckets" role="tablist" aria-label="Assignment status">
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
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const {
    state,
    getAssignmentForCurrentUser,
    getStudentAssignmentSubmission,
    startStudentAssignment,
    saveStudentAssignmentProgress,
    submitStudentAssignment,
  } = useDemo();
  const assignment = getAssignmentForCurrentUser(assignmentId);
  const submission = getStudentAssignmentSubmission(assignmentId);
  const [answers, setAnswers] = useState({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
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
  const begin = () => {
    setError("");
    const result = startStudentAssignment(assignment.id);
    if (result.error) setError(result.error);
    else setMessage("Assignment started. Your progress is saved in this browser.");
  };
  const save = () => {
    const result = saveStudentAssignmentProgress(assignment.id, answers);
    setError(result.error || "");
    setMessage(result.error ? "" : "Progress saved.");
  };
  const submit = () => {
    if (!window.confirm("Submit your answers? You cannot edit them afterward."))
      return;
    const result = submitStudentAssignment(assignment.id, answers);
    setError(result.error || "");
    setMessage(result.error ? "" : "Assignment submitted successfully.");
  };
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">{assignment.className}</span>
          <h1>{assignment.title}</h1>
          <p>{assignment.instructions}</p>
        </div>
        <Button to="/assignments" variant="secondary">Back to assignments</Button>
      </div>
      <Card className="assignment-summary">
        <span>{assignment.questions.length} questions · {assignment.totalPoints} points</span>
        <span>{dueTime ? `Due ${dueTime.toLocaleString()}` : "No due date set"}</span>
        <span className={`feedback-status ${submission?.status === "graded" ? "resolved" : ""}`}>
          {submission ? difficultyLabels[submission.status] : "Not Started"}
        </span>
        {submission?.score !== null && submission?.score !== undefined && (
          <b>Score: {submission.score}/{submission.totalPoints}</b>
        )}
      </Card>
      {assignment.status === "archived" && (
        <p className="form-error" role="status">
          This assignment was archived; existing work is available for review only.
        </p>
      )}
      {notOpen && !submission && (
        <Card><p>This assignment opens {startTime.toLocaleString()}.</p></Card>
      )}
      {!submission && !notOpen && assignment.status === "published" && (
        <Card className="assignment-start-card">
          <p>
            {pastDue && !assignment.allowLateSubmissions
              ? "The deadline has passed and late submissions are not allowed."
              : "Start when you are ready. Your answers can be saved before submission."}
          </p>
          <Button
            onClick={begin}
            disabled={pastDue && !assignment.allowLateSubmissions}
          >
            Start assignment
          </Button>
        </Card>
      )}
      {submission && (
        <>
          <div className="assignment-response-list">
            {submission.questions.map((question, index) => (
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
              <h2>Teacher feedback</h2>
              <p>{submission.feedback}</p>
            </Card>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          {message && <p className="form-success" role="status">{message}</p>}
          {!submitted && (
            <div className="assignment-form-actions">
              <Button variant="secondary" onClick={save}>Save progress</Button>
              <Button
                onClick={submit}
                disabled={!canSubmit || assignment.status !== "published"}
              >
                Submit assignment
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
              <h2>{submission.status === "graded" ? "Grading complete" : "Submission received"}</h2>
              <p>
                Submitted {new Date(submission.submittedAt).toLocaleString()}.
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
  const { assignmentId } = useParams();
  const {
    state,
    getAssignmentForCurrentUser,
    getTeacherAssignmentSubmissions,
    gradeAssignmentSubmission,
  } = useDemo();
  const [gradesBySubmission, setGradesBySubmission] = useState({});
  const [feedbackBySubmission, setFeedbackBySubmission] = useState({});
  const [messages, setMessages] = useState({});
  const assignment = getAssignmentForCurrentUser(assignmentId);
  if (!state.authenticated || state.profile.role !== "Teacher")
    return <Navigate to="/dashboard" replace />;
  if (!assignment) return <Navigate to="/assignments" replace />;
  const submissions = getTeacherAssignmentSubmissions(assignment.id);
  const saveGrade = (submission, event) => {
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
    const result = gradeAssignmentSubmission(
      assignment.id,
      submission.id,
      grades,
      feedbackBySubmission[submission.id] ?? submission.feedback,
    );
    setMessages((current) => ({
      ...current,
      [submission.id]: result.error || "Grading saved.",
    }));
  };
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">{assignment.className}</span>
          <h1>Review submissions</h1>
          <p>{assignment.title} · {assignment.totalPoints} total points</p>
        </div>
        <Button to="/assignments" variant="secondary">Back to assignments</Button>
      </div>
      {submissions.length === 0 ? (
        <Card><Empty title="No submissions yet">Student submissions will appear here.</Empty></Card>
      ) : (
        <div className="assignment-list">
          {submissions.map((submission) => (
            <Card className="assignment-review-card" key={submission.id}>
              <div className="assignment-card-header">
                <div>
                  <h2>{submission.studentEmail}</h2>
                  <span className={`feedback-status ${submission.status === "graded" ? "resolved" : ""}`}>
                    {difficultyLabels[submission.status]}
                  </span>
                </div>
                <b>
                  {submission.score === null
                    ? `${submission.autoScore} auto points pending manual grading`
                    : `${submission.score}/${submission.totalPoints}`}
                </b>
              </div>
              <p>Submitted {new Date(submission.submittedAt).toLocaleString()}</p>
              {submission.questions.some(
                (question) => question.type === "Short Answer",
              ) && (
                <p className="assignment-grade-progress">
                  Short answers graded{" "}
                  {
                    submission.questions.filter(
                      (question) =>
                        question.type === "Short Answer" &&
                        Number.isFinite(
                          submission.manualGrades?.[question.questionId]?.score,
                        ),
                    ).length
                  }{" "}
                  of{" "}
                  {
                    submission.questions.filter(
                      (question) => question.type === "Short Answer",
                    ).length
                  }
                </p>
              )}
              <form onSubmit={(event) => saveGrade(submission, event)}>
                {submission.questions
                  .filter((question) => question.type === "Short Answer")
                  .map((question) => {
                    const existingGrade =
                      submission.manualGrades?.[question.questionId];
                    const currentGrade =
                      gradesBySubmission[submission.id]?.[question.questionId];
                    return (
                      <div className="assignment-manual-grade" key={question.questionId}>
                        <h3>{question.question}</h3>
                        <p><b>Student answer:</b> {submission.answers[question.questionId]}</p>
                        <p><b>Accepted answer:</b> {question.correctAnswer}</p>
                        <label>
                          Mark (0–{question.points})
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
                          Question feedback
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
                  Overall feedback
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
                  <Button type="submit">Save grading</Button>
                  {messages[submission.id] && (
                    <span role="status">{messages[submission.id]}</span>
                  )}
                </div>
              </form>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
