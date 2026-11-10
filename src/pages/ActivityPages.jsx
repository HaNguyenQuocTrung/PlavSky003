import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Button, Card, ProgressBar, Badge, Empty } from "../components/UI";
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
  const { state } = useDemo();
  const [nameFilter, setNameFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  const topics = [...new Set(practiceQuestions.map((question) => question.topic))];

  const filteredHistory = state.history.filter((item) => {
    const nameMatch =
      !nameFilter ||
      item.label.toLowerCase().includes(nameFilter.toLowerCase());
    const detailText = (item.detail || "").toLowerCase();
    const relatedPath = paths.find((path) =>
      path.lessons.some(
        (lesson) => lesson.title.toLowerCase() === detailText,
      ),
    );
    const topicText = [
      item.topic,
      relatedPath?.title,
      item.detail,
      item.label,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const topicMatch =
      !topicFilter || topicText.includes(topicFilter.toLowerCase());
    const dateMatch =
      !dateFilter ||
      String(item.date || "").slice(0, 10) === dateFilter;

    return nameMatch && topicMatch && dateMatch;
  });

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

      {state.history.length ? (
        <>
          <div className="history-filters">
            <input
              type="text"
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
              placeholder="Search by name"
            />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Search by date"
            />
            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              aria-label="Search by topic"
            >
              <option value="">All topics</option>
              {topics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>
            {(nameFilter || topicFilter || dateFilter) && (
              <button type="button" className="clear-filters" onClick={clearFilters}>
                Clear
              </button>
            )}
          </div>

          {filteredHistory.length ? (
            <Card className="history-list">
              {filteredHistory.map((a) => (
                <div key={a.id}>
                  <span>✓</span>
                  <div>
                    <b>{a.label}</b>
                    <p>{a.detail || "PlavSky demo activity"}</p>
                  </div>
                  <time>{new Date(a.date).toLocaleString()}</time>
                </div>
              ))}
            </Card>
          ) : (
            <Empty title="No matching history">
              Try another name, date, or topic filter.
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
  const { state, setState } = useDemo();
  const [form, setForm] = useState(state.profile),
    [saved, setSaved] = useState(false);
  const save = (e) => {
    e.preventDefault();
    setState((s) => ({ ...s, profile: form }));
    setSaved(true);
  };
  const initials = state.profile.name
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
          <span className="avatar large">{initials}</span>
          <h2>{state.profile.name}</h2>
          <p>{state.profile.email}</p>
          <div>
            <b>{state.xp}</b>
            <span>XP earned</span>
          </div>
        </Card>
        <Card>
          <h2>Edit demo profile</h2>
          <p className="muted">Changes persist locally in this browser.</p>
          <form onSubmit={save}>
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
            {saved && (
              <p className="form-success">Profile saved for this demo.</p>
            )}
            <Button type="submit">Save changes</Button>
          </form>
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
