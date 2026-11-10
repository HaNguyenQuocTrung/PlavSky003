import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Button, Card, ProgressBar, Badge, Empty } from "../components/UI";
import { StudentIdDisplay } from "../components/StudentIdDisplay";
import {
  practiceQuestions,
  quizzes,
  findPath,
  paths,
  pathIcon,
} from "../data/learningData";
import { useDemo, pathPercent } from "../context/DemoContext";

function isTypingTarget() {
  const el = document.activeElement;
  const tag = el?.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el?.isContentEditable
  );
}

function choiceIndexFromKey(e, choiceCount) {
  if (e.metaKey || e.ctrlKey || e.altKey) return -1;
  if (isTypingTarget()) return -1;
  let idx = -1;
  if (e.key >= "1" && e.key <= "4") idx = parseInt(e.key, 10) - 1;
  else if (e.key.length === 1 && /[a-dA-D]/.test(e.key))
    idx = e.key.toUpperCase().charCodeAt(0) - 65;
  return idx >= 0 && idx < choiceCount ? idx : -1;
}
export function Practice() {
  const [index, setIndex] = useState(0),
    [selected, setSelected] = useState(null),
    [submitted, setSubmitted] = useState(false),
    [done, setDone] = useState(false);
  const { addActivity } = useDemo();
  const recorded = useRef(false);
  useEffect(() => {
    if (done && !recorded.current) {
      recorded.current = true;
      addActivity(
        "Practice session completed",
        `${practiceQuestions.length} questions`,
      );
    }
  }, [done]);
  const q = practiceQuestions[index];
  const submittedRef = useRef(submitted);
  submittedRef.current = submitted;
  const doneRef = useRef(done);
  doneRef.current = done;
  const questionRef = useRef(q);
  questionRef.current = q;
  useEffect(() => {
    const handler = (e) => {
      if (submittedRef.current || doneRef.current) return;
      const choiceCount = questionRef.current?.choices?.length || 0;
      const idx = choiceIndexFromKey(e, choiceCount);
      if (idx >= 0) setSelected(idx);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const next = () => {
    if (index >= practiceQuestions.length - 1) setDone(true);
    else {
      setIndex(index + 1);
      setSelected(null);
      setSubmitted(false);
    }
  };
  if (done)
    return (
      <div className="completion">
        <span>✦</span>
        <h1>Practice complete.</h1>
        <p>
          You worked through {practiceQuestions.length} focused questions. Come
          back anytime to reinforce the basics.
        </p>
        <Button
          onClick={() => {
            setIndex(0);
            setDone(false);
            setSelected(null);
            setSubmitted(false);
            recorded.current = false;
          }}
        >
          Practice again
        </Button>
        <Button variant="secondary" to="/learning-paths">
          Return to paths
        </Button>
      </div>
    );
  if (!q)
    return (
      <Empty title="Practice is unavailable">
        There are no questions to show right now.
      </Empty>
    );
  return (
    <div className="activity-page">
      <div className="page-title">
        <div>
          <span className="eyebrow">PRACTICE STUDIO</span>
          <h1>One concept at a time.</h1>
          <p>
            Use short questions to strengthen your recall across each
            foundation.
          </p>
        </div>
      </div>
      <Card className="question-card">
        <div className="question-top">
          <Badge>{q.topic}</Badge>
          <span>
            Question {index + 1} of {practiceQuestions.length}
          </span>
        </div>
        <ProgressBar
          value={Math.round((index / practiceQuestions.length) * 100)}
        />
        <h2>{q.question}</h2>
        <div className="choices">
          {q.choices.map((choice, i) => (
            <button
              key={choice}
              onClick={() => !submitted && setSelected(i)}
              className={`${selected === i ? "selected" : ""} ${submitted ? (i === q.answer ? "correct" : selected === i ? "wrong" : "") : ""}`}
            >
              <b>{String.fromCharCode(65 + i)}</b>
              {choice}
            </button>
          ))}
        </div>
        {submitted ? (
          <div
            className={
              selected === q.answer ? "answer success" : "answer error"
            }
          >
            <b>{selected === q.answer ? "Exactly." : "A useful correction."}</b>{" "}
            {q.explanation}
          </div>
        ) : null}
        <div className="question-actions">
          {!submitted ? (
            <Button
              disabled={selected === null}
              onClick={() => setSubmitted(true)}
            >
              Check answer
            </Button>
          ) : (
            <Button onClick={next}>
              {index === practiceQuestions.length - 1
                ? "Finish practice"
                : "Next question →"}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
export function Quizzes() {
  const { state } = useDemo();
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">KNOWLEDGE CHECKPOINTS</span>
          <h1>Put your learning to the test.</h1>
          <p>Short, focused quizzes tied to each learning path.</p>
        </div>
      </div>
      <div className="quiz-list">
        {quizzes.map((q) => {
          const path = findPath(q.pathId),
            result = state.quizResults[q.id];
          return (
            <Card key={q.id} className="quiz-row">
              <div className="mini-icon" style={{ background: path.color }}>
                {pathIcon(path.id)}
              </div>
              <div>
                <Badge>{q.difficulty}</Badge>
                <h2>{q.title}</h2>
                <p>
                  {q.questions.length} questions · {path.title}
                </p>
              </div>
              {result ? (
                <div className="quiz-status">
                  <b>
                    {result.score}/{result.total}
                  </b>
                  <small>Latest score</small>
                </div>
              ) : (
                <div className="quiz-status">
                  <b>—</b>
                  <small>Not attempted</small>
                </div>
              )}
              <Button to={`/quizzes/${q.id}`}>
                {result ? "Try again" : "Start quiz"} →
              </Button>
            </Card>
          );
        })}
      </div>
    </>
  );
}
export function QuizAttempt() {
  const { quizId } = useParams();
  const quiz = quizzes.find((q) => q.id === quizId);
  const { saveQuiz } = useDemo();
  const nav = useNavigate();
  const [index, setIndex] = useState(0),
    [answers, setAnswers] = useState({});
  const quizRef = useRef(quiz);
  quizRef.current = quiz;
  const indexRef = useRef(index);
  indexRef.current = index;
  useEffect(() => {
    const handler = (e) => {
      const currentQ = quizRef.current?.questions[indexRef.current];
      if (!currentQ) return;
      const choiceCount = currentQ.choices?.length || 0;
      const idx = choiceIndexFromKey(e, choiceCount);
      if (idx >= 0) setAnswers((prev) => ({ ...prev, [currentQ.id]: idx }));
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  if (!quiz)
    return (
      <Empty title="Quiz not found">Choose a quiz from the catalogue.</Empty>
    );
  const q = quiz.questions[index];
  const submit = () => {
    const score = quiz.questions.reduce(
      (n, item) => n + (answers[item.id] === item.answer ? 1 : 0),
      0,
    );
    saveQuiz(quiz.id, score, quiz.questions.length);
    nav(`/quizzes/${quiz.id}/result`, { state: { answers, score } });
  };
  return (
    <div className="attempt">
      <Link className="back-link" to="/quizzes">
        ← Quiz catalogue
      </Link>
      <div className="question-top">
        <span>{quiz.title}</span>
        <b>
          {index + 1} / {quiz.questions.length}
        </b>
      </div>
      <ProgressBar
        value={Math.round(((index + 1) / quiz.questions.length) * 100)}
      />
      <Card className="question-card">
        <span className="eyebrow">QUESTION {index + 1}</span>
        <h1>{q.question}</h1>
        <div className="choices">
          {q.choices.map((c, i) => (
            <button
              key={c}
              onClick={() => setAnswers({ ...answers, [q.id]: i })}
              className={answers[q.id] === i ? "selected" : ""}
            >
              <b>{String.fromCharCode(65 + i)}</b>
              {c}
            </button>
          ))}
        </div>
        <div className="quiz-nav">
          <Button
            variant="secondary"
            disabled={!index}
            onClick={() => setIndex(index - 1)}
          >
            ← Previous
          </Button>
          {index < quiz.questions.length - 1 ? (
            <Button onClick={() => setIndex(index + 1)}>Next →</Button>
          ) : (
            <Button
              disabled={Object.keys(answers).length < quiz.questions.length}
              onClick={submit}
            >
              Submit quiz
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
export function QuizResult() {
  const { quizId } = useParams();
  const quiz = quizzes.find((q) => q.id === quizId);
  const nav = useNavigate();
  const location = useLocation();
  const { state } = useDemo();
  const result = state.quizResults[quizId];
  const answers = location.state?.answers || {};
  if (!quiz || !result)
    return (
      <Empty title="No quiz result yet">
        Complete the quiz to see your result.
      </Empty>
    );
  return (
    <div className="result-page">
      <div className="score-card">
        <span>{result.score === result.total ? "★" : "✓"}</span>
        <h1>
          {result.score} / {result.total}
        </h1>
        <p>
          {result.score === result.total
            ? "Excellent work—you have a strong handle on these foundations."
            : "Your result is saved in this demo. Review the explanations, then retry when ready."}
        </p>
        <Button onClick={() => nav(`/quizzes/${quizId}`)}>Retry quiz</Button>
        <Button variant="secondary" to="/quizzes">
          All quizzes
        </Button>
      </div>
      <h2>Answer review</h2>
      <div className="review-list">
        {quiz.questions.map((q, i) => {
          const answer = answers[q.id];
          const correct = answer === q.answer;
          return (
            <Card
              key={q.id}
              className={correct ? "review correct-review" : "review"}
            >
              <span>{correct ? "✓" : "→"}</span>
              <div>
                <b>
                  {i + 1}. {q.question}
                </b>
                <p>
                  {answer === undefined
                    ? "No answer selected"
                    : `Your answer: ${q.choices[answer]}`}
                </p>
                <small>
                  <b>Correct answer: {q.choices[q.answer]}</b> · {q.explanation}
                </small>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
export function Progress() {
  const { state } = useDemo();
  const lessons = Object.values(state.progress).reduce(
    (n, a) => n + a.length,
    0,
  );
  const completedQuizzes = Object.keys(state.quizResults).length;
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">YOUR PROGRESS</span>
          <h1>A clear view of your journey.</h1>
          <p>Progress is a record of practice—not a race.</p>
        </div>
      </div>
      <div className="metric-grid">
        <Card>
          <b>{lessons}</b>
          <span>Lessons completed</span>
        </Card>
        <Card>
          <b>{completedQuizzes}</b>
          <span>Quizzes completed</span>
        </Card>
        <Card>
          <b>{state.xp}</b>
          <span>XP collected</span>
        </Card>
      </div>
      <Card className="progress-table">
        <h2>Progress by path</h2>
        {paths.map((path) => (
          <div key={path.id}>
            <span className="mini-icon" style={{ background: path.color }}>
              {pathIcon(path.id)}
            </span>
            <b>{path.title}</b>
            <ProgressBar value={pathPercent(state, path)} />
            <small>
              {(state.progress[path.id] || []).length}/{path.lessons.length}{" "}
              lessons
            </small>
          </div>
        ))}
      </Card>
    </>
  );
}
export function History() {
  const { state, deleteActivities, persistenceStatus } = useDemo();
  const [nameFilter, setNameFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [activityFilter, setActivityFilter] = useState("all");
  const [selectedActivities, setSelectedActivities] = useState(() => new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const topics = [...new Set(practiceQuestions.map((question) => question.topic))];
  const activityTypes = [...new Set(state.history.map((item) => item.label))];
  const filteredActivities = state.history
    .map((activity, index) => ({ activity, index }))
    .filter(({ activity }) => {
      const nameMatch =
        !nameFilter ||
        activity.label.toLowerCase().includes(nameFilter.toLowerCase()) ||
        (activity.detail || "").toLowerCase().includes(nameFilter.toLowerCase());
      const detailText = (activity.detail || "").toLowerCase();
      const relatedPath = paths.find((path) =>
        path.lessons.some(
          (lesson) => lesson.title.toLowerCase() === detailText,
        ),
      );
      const topicText = [
        activity.topic,
        relatedPath?.title,
        activity.detail,
        activity.label,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      const topicMatch =
        !topicFilter || topicText.includes(topicFilter.toLowerCase());
      const dateMatch =
        !dateFilter ||
        String(activity.date || "").slice(0, 10) === dateFilter;
      const activityMatch =
        activityFilter === "all" || activity.label === activityFilter;
      return nameMatch && topicMatch && dateMatch && activityMatch;
    });
  const allFilteredSelected =
    filteredActivities.length > 0 &&
    filteredActivities.every(({ activity }) => selectedActivities.has(activity));
  const toggleSelection = (activity) => {
    setSelectedActivities((current) => {
      const next = new Set(current);
      if (next.has(activity)) next.delete(activity);
      else next.add(activity);
      return next;
    });
    setConfirmDelete(false);
  };
  const toggleFilteredSelection = () => {
    setSelectedActivities((current) => {
      const next = new Set(current);
      for (const { activity } of filteredActivities) {
        if (allFilteredSelected) next.delete(activity);
        else next.add(activity);
      }
      return next;
    });
    setConfirmDelete(false);
  };
  const removeSelected = () => {
    deleteActivities([...selectedActivities]);
    setSelectedActivities(new Set());
    setConfirmDelete(false);
  };
  const clearFilters = () => {
    setNameFilter("");
    setTopicFilter("");
    setDateFilter("");
  };

  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">ACTIVITY HISTORY</span>
          <h1>Your learning trail.</h1>
          <p>A chronological record of your work in this demo workspace.</p>
        </div>
      </div>
      {persistenceStatus === "initializing" ? (
        <Empty title="Loading your history">
          Please wait while your data loads.
        </Empty>
      ) : state.history.length ? (
        <>
          <div className="history-filters">
            <input
              type="search"
              value={nameFilter}
              onChange={(event) => setNameFilter(event.target.value)}
              placeholder="Search by activity or detail"
              aria-label="Search history by activity or detail"
            />
            <input
              type="date"
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value)}
              aria-label="Search by date"
            />
            <select
              value={topicFilter}
              onChange={(event) => setTopicFilter(event.target.value)}
              aria-label="Search by topic"
            >
              <option value="">All topics</option>
              {topics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>
            <select
              value={activityFilter}
              onChange={(event) => setActivityFilter(event.target.value)}
              aria-label="Filter history by activity type"
            >
              <option value="all">All activity types</option>
              {activityTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            {(nameFilter ||
              topicFilter ||
              dateFilter ||
              activityFilter !== "all") && (
              <button
                type="button"
                className="clear-filters"
                onClick={() => {
                  clearFilters();
                  setActivityFilter("all");
                }}
              >
                Clear
              </button>
            )}
          </div>
          <div>
            <Button
              variant="secondary"
              onClick={toggleFilteredSelection}
              disabled={!filteredActivities.length}
            >
              {allFilteredSelected ? "Deselect filtered" : "Select all filtered"}
            </Button>{" "}
            <Button
              variant="ghost"
              onClick={() => {
                setSelectedActivities(new Set());
                setConfirmDelete(false);
              }}
              disabled={!selectedActivities.size}
            >
              Clear selection
            </Button>
            <span aria-live="polite">{selectedActivities.size} selected</span>{" "}
            <Button
              variant="secondary"
              onClick={() => setConfirmDelete(true)}
              disabled={!selectedActivities.size}
            >
              Delete selected
            </Button>
          </div>
          {confirmDelete && (
            <div role="alertdialog" aria-label="Confirm history deletion">
              <p>
                Delete {selectedActivities.size} selected history record
                {selectedActivities.size === 1 ? "" : "s"}?
              </p>
              <Button onClick={removeSelected}>Confirm delete</Button>{" "}
              <Button
                variant="ghost"
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
            </div>
          )}
          {persistenceStatus === "blocked" && (
            <p className="form-error" role="status">
              History changes are kept for this session only and cannot be saved.
            </p>
          )}
          {filteredActivities.length ? (
            <Card className="history-list">
              {filteredActivities.map(({ activity, index }) => (
                <div className="history-entry" key={`${activity.id}-${index}`}>
                  <input
                    className="history-entry-checkbox"
                    type="checkbox"
                    checked={selectedActivities.has(activity)}
                    onChange={() => toggleSelection(activity)}
                    aria-label={`Select ${activity.label} record`}
                  />
                  <span>✓</span>
                  <div>
                    <b>{activity.label}</b>
                    <p>{activity.detail || "PlavSky demo activity"}</p>
                  </div>
                  <time>{new Date(activity.date).toLocaleString()}</time>
                </div>
              ))}
            </Card>
          ) : (
            <Empty title="No matching activity">
              Try different search terms or filters.
            </Empty>
          )}
        </>
      ) : (
        <Empty title="No activity yet">
          Your lessons and quiz results will appear here as you learn.
        </Empty>
      )}
    </>
  );
}
export function Profile() {
  const { state, updateCurrentProfile, persistenceStatus } = useDemo();
  const [form, setForm] = useState(null);
  const [isDirty, setIsDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (persistenceStatus === "initializing" || isDirty) return;
    setForm({ ...state.profile });
  }, [persistenceStatus, state.profile, isDirty]);

  const save = (e) => {
    e.preventDefault();
    if (persistenceStatus === "initializing" || !form) return;
    const updatedProfile = { ...form };
    const result = updateCurrentProfile(updatedProfile);
    if (result.error) {
      setError(result.error);
      setSaved(false);
      return;
    }
    setError("");
    setForm({ ...state.profile, name: updatedProfile.name.trim() });
    setIsDirty(false);
    setSaved(true);
  };
  const initials =
    persistenceStatus === "initializing"
      ? ""
      : state.profile.name
          .split(" ")
          .map((x) => x[0])
          .join("");
  return (
    <div className="profile-page">
      <div className="page-title">
        <div>
          <span className="eyebrow">YOUR PROFILE</span>
          <h1>Profile and learning summary.</h1>
        </div>
      </div>
      <div className="profile-grid">
        <Card className="profile-summary">
          {persistenceStatus === "initializing" ? (
            <p className="muted">Loading your profile...</p>
          ) : (
            <>
              <span className="avatar large">{initials}</span>
              <h2>{state.profile.name}</h2>
              <p>{state.profile.email}</p>
              {state.profile.role === "Student" && (
                <StudentIdDisplay
                  studentId={state.profile.studentId}
                  compact
                />
              )}
              <div>
                <b>{state.xp}</b>
                <span>XP earned</span>
              </div>
            </>
          )}
        </Card>
        <Card>
          <h2>Edit demo profile</h2>
          <p className="muted">
            {persistenceStatus === "blocked"
              ? "Changes are kept for this session only because browser storage is unavailable."
              : "Changes persist locally in this browser."}
          </p>
          {persistenceStatus === "initializing" || !form ? (
            <p className="muted">Loading your profile...</p>
          ) : (
            <form onSubmit={save}>
              <label>
                Name
                <input
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value });
                    setIsDirty(true);
                    setSaved(false);
                  }}
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  value={form.email}
                  readOnly
                  aria-describedby="profile-email-help"
                />
              </label>
              <small id="profile-email-help" className="muted">
                Email identifies this demo account and cannot be changed here.
              </small>
              {error && <p className="form-error" role="alert">{error}</p>}
              {saved && (
                <p
                  className={
                    persistenceStatus === "blocked"
                      ? "form-error"
                      : "form-success"
                  }
                >
                  {persistenceStatus === "blocked"
                    ? "Profile updated for this session only; it was not saved to browser storage."
                    : "Profile saved for this demo."}
                </p>
              )}
              <Button type="submit">Save changes</Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
export function Settings() {
  const { state, setState } = useDemo();
  const pref = state.preferences;
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">SETTINGS</span>
          <h1>Make the space your own.</h1>
          <p>These preferences apply only to this local frontend demo.</p>
        </div>
      </div>
      <Card className="settings">
        <h2>Learning preferences</h2>
        <label className="toggle">
          <input
            type="checkbox"
            checked={pref.reminders}
            onChange={(e) =>
              setState((s) => ({
                ...s,
                preferences: { ...s.preferences, reminders: e.target.checked },
              }))
            }
          />
          <span />
          <div>
            <b>Learning reminders</b>
            <small>Show gentle prompts within this demo.</small>
          </div>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={pref.compact}
            onChange={(e) =>
              setState((s) => ({
                ...s,
                preferences: { ...s.preferences, compact: e.target.checked },
              }))
            }
          />
          <span />
          <div>
            <b>Compact view</b>
            <small>Use a denser information layout.</small>
          </div>
        </label>
        <div className="demo-notice">
          ⓘ This is a frontend prototype. No account, messages, or preferences
          are synced to a server.
        </div>
      </Card>
    </>
  );
}
