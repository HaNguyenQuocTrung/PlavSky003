import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button, Card, ProgressBar, Badge, Empty } from "../components/UI";
import {
  paths,
  findPath,
  findLesson,
  PATH_DOMAINS,
  pathIcon,
} from "../data/learningData";
import { useDemo, pathPercent } from "../context/DemoContext";
import { PathCard } from "./PublicPages";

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
export function Dashboard() {
  const { state } = useDemo();
  const active =
    paths.find(
      (p) =>
        (state.progress[p.id] || []).length > 0 && pathPercent(state, p) < 100,
    ) || paths[0];
  const pct = pathPercent(state, active);
  const total = paths.reduce(
    (n, p) => n + (state.progress[p.id] || []).length,
    0,
  );
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">YOUR LEARNING SPACE</span>
          <h1>Welcome back, {state.profile.name.split(" ")[0]}.</h1>
          <p>Small progress is still progress. Pick up where you left off.</p>
        </div>
        <Button to="/learning-paths" variant="secondary">
          Browse paths
        </Button>
      </div>
      <div className="dashboard-grid">
        <Card className="continue-card">
          <div>
            <Badge>{pct ? "IN PROGRESS" : "READY WHEN YOU ARE"}</Badge>
            <h2>{active.title}</h2>
            <p>
              {pct
                ? `${pct}% complete · Continue your current path.`
                : "Start with a focused lesson and build steady momentum."}
            </p>
            <Button
              to={`/learning-paths/${active.id}/lessons/${active.lessons[(state.progress[active.id] || []).length]?.id || active.lessons[0].id}`}
            >
              {pct ? "Continue learning" : "Begin path"} →
            </Button>
          </div>
          <div className="continue-ring">
            <b>{pct}%</b>
            <span>complete</span>
          </div>
        </Card>
        <Card className="xp-card">
          <span className="eyebrow">YOUR MOMENTUM</span>
          <h2>
            {state.xp} <small>XP</small>
          </h2>
          <p>
            {total
              ? `${total} lesson${total === 1 ? "" : "s"} completed across your paths.`
              : "Complete a lesson to start your progress story."}
          </p>
          <div className="streak">
            ◉{" "}
            <span>
              <b>
                {state.history.length ? "Active learning" : "Ready to begin"}
              </b>
              <small>
                {state.history.length
                  ? "Keep your rhythm going."
                  : "Your first lesson is waiting."}
              </small>
            </span>
          </div>
        </Card>
      </div>
      <div className="two-col">
        <section>
          <div className="section-head compact">
            <h2>Progress overview</h2>
            <Link to="/progress">See details →</Link>
          </div>
          <Card>
            {paths.map((p) => (
              <div className="overview-row" key={p.id}>
                <span className="mini-icon" style={{ background: p.color }}>
                  {pathIcon(p.id)}
                </span>
                <div>
                  <b>{p.title}</b>
                  <small>
                    {(state.progress[p.id] || []).length} of {p.lessons.length}{" "}
                    lessons
                  </small>
                </div>
                <ProgressBar value={pathPercent(state, p)} />
              </div>
            ))}
          </Card>
        </section>
        <section>
          <div className="section-head compact">
            <h2>Recent activity</h2>
            <Link to="/history">View history →</Link>
          </div>
          <Card className="activity-list">
            {state.history.length ? (
              state.history.slice(0, 4).map((a) => (
                <div key={a.id}>
                  <span>✓</span>
                  <p>
                    <b>{a.label}</b>
                    <small>{a.detail}</small>
                  </p>
                  <time>{new Date(a.date).toLocaleDateString()}</time>
                </div>
              ))
            ) : (
              <Empty title="Your activity will appear here">
                Finish a lesson or quiz to create your first entry.
              </Empty>
            )}
          </Card>
        </section>
      </div>
      <div className="section-head compact">
        <h2>Recommended next</h2>
        <Link to="/learning-paths">All learning paths →</Link>
      </div>
      <div className="path-grid">
        {paths.slice(0, 3).map((p) => (
          <PathCard key={p.id} path={p} />
        ))}
      </div>
    </>
  );
}
export function LearningPaths() {
  const [term, setTerm] = useState("");
  const [level, setLevel] = useState("All");
  const [domain, setDomain] = useState("All");
  const query = term.trim().toLowerCase();
  const result = paths.filter((p) => {
    const matchesLevel = level === "All" || p.level === level;
    const matchesDomain = domain === "All" || p.domain === domain;
    const matchesSearch =
      !query ||
      p.title.toLowerCase().includes(query) ||
      p.lessons.some((l) => l.title.toLowerCase().includes(query));
    return matchesLevel && matchesDomain && matchesSearch;
  });
  const grouped = PATH_DOMAINS.map((label) => ({
    label,
    items: result.filter((p) => p.domain === label),
  })).filter((group) => group.items.length);
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">LEARNING PATHS</span>
          <h1>Choose your next horizon.</h1>
          <p>Practical foundations for building on the web and beyond.</p>
        </div>
      </div>
      <div className="filters">
        <input
          aria-label="Search learning paths"
          placeholder="Search paths or lessons"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        <select
          aria-label="Filter by level"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option>All</option>
          <option>Beginner</option>
        </select>
        <select
          aria-label="Filter by domain"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
        >
          <option>All</option>
          {PATH_DOMAINS.map((label) => (
            <option key={label}>{label}</option>
          ))}
        </select>
      </div>
      {grouped.length ? (
        grouped.map((group) => (
          <section key={group.label} className="path-domain">
            <div className="section-head compact">
              <h2>{group.label}</h2>
            </div>
            <div className="path-grid large">
              {group.items.map((p) => (
                <PathCard key={p.id} path={p} />
              ))}
            </div>
          </section>
        ))
      ) : (
        <Empty title="No paths found">
          Try another search term or clear the filters.
        </Empty>
      )}
    </>
  );
}
export function PathDetail() {
  const { id } = useParams();
  const path = findPath(id);
  const { state, resetPath } = useDemo();
  const [confirm, setConfirm] = useState(false);
  if (!path)
    return (
      <Empty title="Path not found">This learning path is not available.</Empty>
    );
  const done = state.progress[path.id] || [];
  const pct = pathPercent(state, path);
  const next =
    path.lessons.find((l) => !done.includes(l.id)) || path.lessons[0];
  return (
    <>
      <Link className="back-link" to="/learning-paths">
        ← All paths
      </Link>
      <section className="path-hero">
        <div className="path-icon" style={{ background: path.color }}>
          {pathIcon(path.id)}
        </div>
        <div>
          <Badge>{path.level}</Badge>
          <h1>{path.title}</h1>
          <p>{path.description}</p>
          <span>
            {path.lessons.length} lessons · {path.duration}
          </span>
        </div>
        <div className="path-hero-action">
          <ProgressBar value={pct} label="Path progress" />
          <Button to={`/learning-paths/${path.id}/lessons/${next.id}`}>
            {pct ? "Continue" : "Start learning"} →
          </Button>
        </div>
      </section>
      <div className="lesson-section-head">
        <div>
          <h2>Lessons</h2>
          <p>Move through the sequence at your own pace.</p>
        </div>
        {confirm ? (
          <div className="confirm">
            <span>Reset only this path?</span>
            <Button
              onClick={() => {
                resetPath(path.id);
                setConfirm(false);
              }}
            >
              Yes, reset
            </Button>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="ghost" onClick={() => setConfirm(true)}>
            Reset path progress
          </Button>
        )}
      </div>
      <ol className="lesson-list">
        {path.lessons.map((l, i) => {
          const complete = done.includes(l.id);
          return (
            <li key={l.id} className={complete ? "done" : ""}>
              <span>{complete ? "✓" : i + 1}</span>
              <div>
                <b>{l.title}</b>
                <small>
                  {l.time} · {complete ? "Completed" : "Ready to learn"}
                </small>
              </div>
              <Link to={`/learning-paths/${path.id}/lessons/${l.id}`}>
                {complete ? "Review" : "Open"} →
              </Link>
            </li>
          );
        })}
      </ol>
    </>
  );
}
export function Lesson() {
  const { id, lessonId } = useParams();
  const path = findPath(id);
  const lesson = findLesson(id, lessonId);
  const { state, completeLesson } = useDemo();
  const nav = useNavigate();
  const [answers, setAnswers] = useState({});
  const selected = answers[lessonId]?.selected ?? null;
  const submitted = answers[lessonId]?.submitted ?? false;
  const selectAnswer = (i) =>
    setAnswers((a) => {
      if (a[lessonId]?.submitted) return a;
      return {
        ...a,
        [lessonId]: { ...a[lessonId], selected: i, submitted: false },
      };
    });
  const submitAnswer = () => {
    if (selected !== null)
      setAnswers((a) => ({
        ...a,
        [lessonId]: { ...a[lessonId], submitted: true },
      }));
  };
  const submittedRef = useRef(submitted);
  submittedRef.current = submitted;
  const lessonRef = useRef(lesson);
  lessonRef.current = lesson;
  const lessonIdRef = useRef(lessonId);
  lessonIdRef.current = lessonId;
  useEffect(() => {
    const handler = (e) => {
      if (submittedRef.current) return;
      const choiceCount = lessonRef.current?.check?.choices?.length || 0;
      const idx = choiceIndexFromKey(e, choiceCount);
      if (idx < 0) return;
      const currentId = lessonIdRef.current;
      setAnswers((a) => {
        if (a[currentId]?.submitted) return a;
        return {
          ...a,
          [currentId]: { ...a[currentId], selected: idx, submitted: false },
        };
      });
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  if (!path || !lesson)
    return (
      <Empty title="Lesson not found">
        Return to a learning path and select another lesson.
      </Empty>
    );
  const index = path.lessons.findIndex((l) => l.id === lesson.id);
  const complete = (state.progress[id] || []).includes(lesson.id);
  const move = (offset) => {
    const target = path.lessons[index + offset];
    if (target) nav(`/learning-paths/${id}/lessons/${target.id}`);
  };
  return (
    <>
      <Link className="back-link" to={`/learning-paths/${id}`}>
        ← {path.title}
      </Link>
      <article className="lesson-page">
        <span className="eyebrow">
          LESSON {index + 1} OF {path.lessons.length}
        </span>
        <h1>{lesson.title}</h1>
        <p className="lead">{lesson.content}</p>
        <pre>
          <code>{lesson.code}</code>
        </pre>
        <Card className="knowledge-check">
          <span className="eyebrow">KNOWLEDGE CHECK</span>
          <h2>{lesson.check.question}</h2>
          <div className="choices">
            {lesson.check.choices.map((c, i) => (
              <button
                key={i}
                className={`${selected === i ? "selected" : ""} ${submitted ? (i === lesson.check.answer ? "correct" : selected === i ? "wrong" : "") : ""}`}
                onClick={() => !submitted && selectAnswer(i)}
              >
                <b>{String.fromCharCode(65 + i)}</b>
                {c}
              </button>
            ))}
          </div>
          {submitted ? (
            <div
              className={
                selected === lesson.check.answer
                  ? "answer success"
                  : "answer error"
              }
            >
              <b>
                {selected === lesson.check.answer ? "Correct!" : "Not quite."}
              </b>{" "}
              {lesson.check.explanation}
            </div>
          ) : (
            <Button disabled={selected === null} onClick={submitAnswer}>
              Check answer
            </Button>
          )}
        </Card>
        <div className="lesson-actions">
          <Button
            variant="secondary"
            disabled={!index}
            onClick={() => move(-1)}
          >
            ← Previous
          </Button>
          <div>
            {!complete ? (
              <Button
                onClick={() => {
                  completeLesson(id, lesson.id);
                  nav(`/learning-paths/${id}`);
                }}
              >
                Mark complete ✓
              </Button>
            ) : (
              <span className="completed-note">✓ Lesson completed</span>
            )}
          </div>
          <Button
            variant="secondary"
            disabled={index === path.lessons.length - 1}
            onClick={() => move(1)}
          >
            Next →
          </Button>
        </div>
      </article>
    </>
  );
}
