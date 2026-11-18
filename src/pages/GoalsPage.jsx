import { useEffect, useState } from "react";
import { Button, Card, ProgressBar, Empty } from "../components/UI";
import { useGoals } from "../context/GoalsContext";
import { useDemo } from "../context/DemoContext";
import { paths } from "../data/learningData";

// ── Progress calculation (read-only from DemoContext — no XP awarded) ───────

function calcProgress(goal, demoState) {
  const { type, targetPathId, targetCount } = goal;
  if (type === "path") {
    const path = paths.find((p) => p.id === targetPathId);
    if (!path) return 0;
    const done = (demoState.progress[targetPathId] || []).length;
    return Math.min(100, Math.round((done / path.lessons.length) * 100));
  }
  if (type === "lessons") {
    const totalDone = Object.values(demoState.progress).reduce(
      (n, arr) => n + arr.length,
      0,
    );
    return Math.min(
      100,
      Math.round((totalDone / Math.max(1, targetCount)) * 100),
    );
  }
  if (type === "quiz") {
    const quizzesDone = Object.keys(demoState.quizResults).length;
    return Math.min(
      100,
      Math.round((quizzesDone / Math.max(1, targetCount)) * 100),
    );
  }
  return 0;
}

function deriveStatus(goal, progress) {
  if (progress >= 100) return "completed";
  if (goal.deadline && goal.deadline < todayLocalStr()) return "overdue";
  if (progress > 0) return "in-progress";
  return "not-started";
}

const STATUS_LABELS = {
  completed: "✓ Completed",
  "in-progress": "▶ In Progress",
  overdue: "⚠ Overdue",
  "not-started": "○ Not Started",
};

// ── Goal type options ────────────────────────────────────────────────────────

const TYPE_OPTIONS = [
  { value: "path", label: "Complete a Learning Path" },
  { value: "lessons", label: "Complete a Number of Lessons" },
  { value: "quiz", label: "Complete a Number of Quizzes" },
];

const PATH_OPTIONS = paths.map((p) => ({ value: p.id, label: p.title }));

const TOTAL_LESSONS = paths.reduce((n, p) => n + p.lessons.length, 0);
const TOTAL_QUIZZES = paths.length; // one quiz per path

// ── Default blank form ───────────────────────────────────────────────────────

const blankForm = () => ({
  title: "",
  description: "",
  type: "path",
  targetPathId: paths[0]?.id || "",
  targetCount: 4,
  deadline: "",
});

// ── Helpers ──────────────────────────────────────────────────────────────────

function todayLocalStr() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatLocalDate(dateStr) {
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return dateStr;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ── GoalForm modal ───────────────────────────────────────────────────────────

function GoalForm({ initial, onSave, onClose }) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const set = (key, val) => setForm((f) => ({ ...f, [key]: val }));

  const submit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return setError("Please enter a goal title.");
    if (form.type === "path" && !form.targetPathId)
      return setError("Please select a learning path.");
    if (
      (form.type === "lessons" || form.type === "quiz") &&
      (!form.targetCount || form.targetCount < 1)
    )
      return setError("Please enter a valid target number.");
    const today = todayLocalStr();
    const deadlineChanged = form.deadline !== (initial.deadline || "");
    if (form.deadline && form.deadline < today && deadlineChanged)
      return setError(
        "Deadline cannot be in the past. Please choose today or a future date.",
      );
    setError("");
    onSave(form);
  };

  const maxCount = form.type === "lessons" ? TOTAL_LESSONS : TOTAL_QUIZZES;

  return (
    <div
      className="goal-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-modal-title"
      onClick={onClose}
    >
      <div className="goal-modal" onClick={(event) => event.stopPropagation()}>
        <h2 id="goal-modal-title">
          {initial.id ? "Edit goal" : "Create a new goal"}
        </h2>
        <p>Set a clear learning target with a deadline.</p>
        <form onSubmit={submit} noValidate>
          <label>
            Goal title
            <input
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="e.g. Finish HTML & CSS path"
              autoFocus
            />
          </label>

          <label>
            Description{" "}
            <span style={{ fontWeight: 400, color: "var(--muted)" }}>
              (optional)
            </span>
            <textarea
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Why this goal matters to you…"
            />
          </label>

          <label>
            Goal type
            <select
              value={form.type}
              onChange={(e) => set("type", e.target.value)}
            >
              {TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          {form.type === "path" && (
            <label>
              Target learning path
              <select
                value={form.targetPathId}
                onChange={(e) => set("targetPathId", e.target.value)}
              >
                {PATH_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <span className="goal-type-hint">
                Progress is calculated from your completed lessons in this path.
              </span>
            </label>
          )}

          {form.type === "lessons" && (
            <label>
              Target number of lessons (max {TOTAL_LESSONS})
              <input
                type="number"
                min={1}
                max={TOTAL_LESSONS}
                value={form.targetCount}
                onChange={(e) =>
                  set(
                    "targetCount",
                    Math.min(
                      TOTAL_LESSONS,
                      Math.max(1, Number(e.target.value)),
                    ),
                  )
                }
              />
              <span className="goal-type-hint">
                Progress is calculated from all lessons completed across every
                path.
              </span>
            </label>
          )}

          {form.type === "quiz" && (
            <label>
              Target number of quizzes (max {TOTAL_QUIZZES})
              <input
                type="number"
                min={1}
                max={TOTAL_QUIZZES}
                value={form.targetCount}
                onChange={(e) =>
                  set(
                    "targetCount",
                    Math.min(
                      TOTAL_QUIZZES,
                      Math.max(1, Number(e.target.value)),
                    ),
                  )
                }
              />
              <span className="goal-type-hint">
                Progress is calculated from quizzes you have completed.
              </span>
            </label>
          )}

          <label>
            Target deadline{" "}
            <span style={{ fontWeight: 400, color: "var(--muted)" }}>
              (optional)
            </span>
            <input
              type="date"
              value={form.deadline}
              min={
                initial.deadline &&
                initial.deadline < todayLocalStr() &&
                form.deadline === initial.deadline
                  ? initial.deadline
                  : todayLocalStr()
              }
              onChange={(e) => set("deadline", e.target.value)}
            />
          </label>

          {error && <p className="form-error">{error}</p>}

          <div className="goal-modal-actions">
            <Button variant="secondary" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">
              {initial.id ? "Save changes" : "Create goal"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── GoalCard ─────────────────────────────────────────────────────────────────

function GoalCard({ goal, progress, status, onEdit, onDelete }) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  const pathTitle =
    goal.type === "path"
      ? paths.find((p) => p.id === goal.targetPathId)?.title
      : null;

  const targetLabel =
    goal.type === "path"
      ? pathTitle || goal.targetPathId
      : goal.type === "lessons"
        ? `${goal.targetCount} lessons`
        : `${goal.targetCount} ${goal.targetCount === 1 ? "quiz" : "quizzes"}`;

  return (
    <Card className="goal-card">
      <div className="goal-card-head">
        <h3>{goal.title}</h3>
        <span className={`goal-status ${status}`}>{STATUS_LABELS[status]}</span>
      </div>

      {goal.description && <p className="goal-desc">{goal.description}</p>}

      <ProgressBar value={progress} label="Progress" />

      <div className="goal-meta">
        <span>◫ {targetLabel}</span>
        {goal.deadline && <span>◷ {formatLocalDate(goal.deadline)}</span>}
        <span style={{ marginLeft: "auto", fontSize: "10px" }}>
          Created {new Date(goal.createdAt).toLocaleDateString()}
        </span>
      </div>

      {confirmDelete ? (
        <div className="goal-actions">
          <span
            style={{
              fontSize: "12px",
              color: "var(--danger)",
              fontWeight: 700,
            }}
          >
            Delete this goal?
          </span>
          <button onClick={() => onDelete(goal.id)}>Yes, delete</button>
          <button onClick={() => setConfirmDelete(false)}>Cancel</button>
        </div>
      ) : (
        <div className="goal-actions">
          <button onClick={() => onEdit(goal)}>Edit</button>
          <button className="delete-btn" onClick={() => setConfirmDelete(true)}>
            Delete
          </button>
        </div>
      )}
    </Card>
  );
}

// ── GoalsPage (main export) ──────────────────────────────────────────────────

export default function GoalsPage() {
  const { goals, addGoal, updateGoal, deleteGoal } = useGoals();
  const { state: demoState } = useDemo();
  const [showForm, setShowForm] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);

  // Derive progress and status for every goal (pure calculation, no XP awarded)
  const enriched = goals.map((goal) => {
    const progress = calcProgress(goal, demoState);
    const status = deriveStatus(goal, progress);
    return { goal, progress, status };
  });

  const totalGoals = goals.length;
  const activeGoals = enriched.filter(
    (e) => e.status === "in-progress" || e.status === "not-started",
  ).length;
  const completedGoals = enriched.filter(
    (e) => e.status === "completed",
  ).length;
  const overdueGoals = enriched.filter((e) => e.status === "overdue").length;

  const openCreate = () => {
    setEditingGoal(null);
    setShowForm(true);
  };
  const openEdit = (goal) => {
    setEditingGoal(goal);
    setShowForm(true);
  };
  const closeForm = () => {
    setShowForm(false);
    setEditingGoal(null);
  };

  const handleSave = (form) => {
    if (editingGoal) {
      updateGoal(editingGoal.id, form);
    } else {
      addGoal(form);
    }
    closeForm();
  };

  return (
    <div className="goals-page">
      {/* Page header */}
      <div className="page-title">
        <div>
          <span className="eyebrow">MY GOALS</span>
          <h1>Track your learning goals.</h1>
          <p>Set a target, stay focused, and watch your progress build.</p>
        </div>
        <Button onClick={openCreate}>+ New goal</Button>
      </div>

      {/* Summary row */}
      {goals.length > 0 && (
        <div className="goals-summary">
          <Card>
            <b>{totalGoals}</b>
            <span>Total goals</span>
          </Card>
          <Card>
            <b>{activeGoals}</b>
            <span>Active</span>
          </Card>
          <Card>
            <b>{completedGoals}</b>
            <span>Completed</span>
          </Card>
          <Card>
            <b style={overdueGoals > 0 ? { color: "var(--danger)" } : {}}>
              {overdueGoals}
            </b>
            <span>Overdue</span>
          </Card>
        </div>
      )}

      {/* Goals grid or empty state */}
      {goals.length === 0 ? (
        <Empty title="No goals yet">
          Create your first learning goal to start tracking your progress.
        </Empty>
      ) : (
        <div className="goals-grid">
          {enriched.map(({ goal, progress, status }) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              progress={progress}
              status={status}
              onEdit={openEdit}
              onDelete={deleteGoal}
            />
          ))}
        </div>
      )}

      {/* Project Goals notice — internal only, not a learner feature */}
      <div className="demo-notice" style={{ marginTop: 32 }}>
        ⓘ <b>Project Goals</b> are a separate internal development feature and
        are not part of the learner workspace. They will be implemented in a
        future admin/management phase.
      </div>

      {/* Create / Edit modal */}
      {showForm && (
        <GoalForm
          initial={editingGoal ? { ...editingGoal } : blankForm()}
          onSave={handleSave}
          onClose={closeForm}
        />
      )}
    </div>
  );
}
