import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Button, Card, Badge, Empty } from "../components/UI";
import { StudentIdDisplay } from "../components/StudentIdDisplay";
import {
  practiceQuestions,
  quizzes,
  findPath,
  paths,
  pathIcon,
} from "../data/learningData";
import { useDemo, pathPercent } from "../context/DemoContext";
import { useAuth } from "../context/AuthContext";
import { gradeDemoQuizAttempt, checkDemoAnswer, loadDemoAnswerKeys } from "../services/demoAssessment";
import { useUiText } from "../context/SettingsContext";
import { useSettings } from "../context/SettingsContext";
import { IS_AWS_MODE } from "../config/appMode";
import { workspaceMutations } from "../repositories/workspaceMutations";
import { CodeExerciseWorkspace } from "../components/CodeExerciseWorkspace";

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
  const [practiceSet, setPracticeSet] = useState("built-in");
  const [practiceMode, setPracticeMode] = useState("mc");
  const [localeFilter, setLocaleFilter] = useState("EN");
  const [gradeFilter, setGradeFilter] = useState("All");
  const [topicFilter, setTopicFilter] = useState("All");
  const [index, setIndex] = useState(0),
    [selected, setSelected] = useState(null),
    [submitted, setSubmitted] = useState(false),
    [done, setDone] = useState(false),
    [checkResult, setCheckResult] = useState(null),
    [checking, setChecking] = useState(false),
    [checkError, setCheckError] = useState("");
  // Preserve per-mode MC state so switching to Code Lab and back keeps answers
  const mcStateRef = useRef({ index: 0, selected: null, submitted: false, done: false, checkResult: null, checkError: "" });
  const { state, addActivity, completePractice } = useDemo();
  const uiText = useUiText();
  const { preferences } = useSettings();
  const allSystemQuestions = (Array.isArray(state.questionBank) ? state.questionBank : [])
    .filter((question) => question.scope === "system" && question.status === "active")
    .map((question) => ({ ...question, isSystemBankQuestion: true }));
  const grades = [...new Set(allSystemQuestions.map((question) => question.grade || question.level).filter(Boolean))].sort();
  const topics = [...new Set(allSystemQuestions.map((question) => question.topic).filter(Boolean))].sort();
  const systemQuestions = allSystemQuestions.filter((question) =>
    (localeFilter === "All" || (question.locale || "EN") === localeFilter) &&
    (gradeFilter === "All" || (question.grade || question.level) === gradeFilter) &&
    (topicFilter === "All" || question.topic === topicFilter));
  const sessionQuestions = practiceSet === "built-in" ? practiceQuestions : systemQuestions.slice(0, 10);
  useEffect(() => {
    setLocaleFilter(preferences.language === "VI" ? "VI" : "EN");
  }, [preferences.language]);
  useEffect(() => {
    setIndex(0); setSelected(null); setSubmitted(false); setDone(false); setCheckResult(null); setCheckError("");
  }, [practiceSet]);
  const switchMode = (nextMode) => {
    if (nextMode === practiceMode) return;
    if (practiceMode === "mc") {
      // Save current MC state before leaving
      mcStateRef.current = { index, selected, submitted, done, checkResult, checkError };
    }
    if (nextMode === "mc") {
      // Restore saved MC state
      const s = mcStateRef.current;
      setIndex(s.index); setSelected(s.selected); setSubmitted(s.submitted);
      setDone(s.done); setCheckResult(s.checkResult); setCheckError(s.checkError);
    }
    setPracticeMode(nextMode);
  };
  const recorded = useRef(false);
  const submissionScrollY = useRef(null);
  useLayoutEffect(() => {
    if (!submitted || submissionScrollY.current === null) return;
    window.scrollTo({ top: submissionScrollY.current, left: 0, behavior: "instant" });
    submissionScrollY.current = null;
  }, [submitted]);
  useEffect(() => {
    if (done && !recorded.current) {
      recorded.current = true;
      addActivity(
        "Practice session completed",
        `${sessionQuestions.length} questions`,
      );
    }
  }, [done]);
  const q = sessionQuestions[index];
  const options = q?.choices?.slice(0, 4) || [];
  const indexRef = useRef(index);
  indexRef.current = index;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const submittedRef = useRef(submitted);
  submittedRef.current = submitted;
  const doneRef = useRef(done);
  doneRef.current = done;
  const next = () => {
    if (indexRef.current >= sessionQuestions.length - 1) setDone(true);
    else {
      setIndex(indexRef.current + 1);
      setSelected(null);
      setSubmitted(false);
      setCheckResult(null);
      setCheckError("");
    }
  };
  const questionRef = useRef(q);
  questionRef.current = q;
  useEffect(() => {
    const handler = (e) => {
      if (doneRef.current) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Enter" && !isTypingTarget()) {
        e.preventDefault();
        if (submittedRef.current) next();
        else if (selectedRef.current !== null) {
          submissionScrollY.current = window.scrollY;
          setSubmitted(true);
        }
        return;
      }
      if (submittedRef.current) return;
      const choiceCount = questionRef.current?.choices?.length || 0;
      const idx = choiceIndexFromKey(e, choiceCount);
      if (idx >= 0) {
        e.preventDefault();
        if (submissionScrollY.current === null) submissionScrollY.current = window.scrollY;
        setSelected(idx);
        return;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [next]);
  if (done)
    return (
      <div className="completion">
        <span>✦</span>
        <h1>Practice complete.</h1>
        <p>
          You worked through {sessionQuestions.length} focused questions. Come
          back anytime to reinforce the basics.
        </p>
        <Button
          onClick={() => {
            setIndex(0);
            setDone(false);
            setSelected(null);
            setSubmitted(false);
            setCheckResult(null);
            setCheckError("");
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
  return (
    <div className="activity-page">
      <div className="page-title">
        <div>
          <span className="eyebrow">PRACTICE STUDIO</span>
          <h1>One concept at a time.</h1>
        <p>Use short sessions to strengthen your recall across each foundation. System Bank sessions include up to 10 questions.</p>
        </div>
      </div>
      <div className="section-head compact" role="tablist" aria-label="Practice mode">
        <button type="button" role="tab" aria-selected={practiceMode === "mc"} data-testid="tab-mc" onClick={() => switchMode("mc")}>Multiple-choice questions</button>
        <button type="button" role="tab" aria-selected={practiceMode === "code-lab"} data-testid="tab-code-lab" onClick={() => switchMode("code-lab")}>Code Lab</button>
      </div>
      {practiceMode === "mc" && <>
      <div className="section-head compact" role="tablist" aria-label="Practice question set">
        <button type="button" role="tab" aria-selected={practiceSet === "built-in"} onClick={() => setPracticeSet("built-in")}>Core practice ({practiceQuestions.length})</button>
        <button type="button" role="tab" aria-selected={practiceSet === "system"} onClick={() => setPracticeSet("system")}>System Question Bank ({allSystemQuestions.length})</button>
      </div>
      {practiceSet === "system" && <div className="question-bank-filters" aria-label="System Bank filters">
        <label>Locale<select aria-label="Locale" value={localeFilter} onChange={(event) => { setLocaleFilter(event.target.value); setIndex(0); }}><option value="All">All locales</option><option value="EN">English</option><option value="VI">Vietnamese</option></select></label>
        <label>Grade<select aria-label="Grade" value={gradeFilter} onChange={(event) => { setGradeFilter(event.target.value); setIndex(0); }}><option value="All">All grades</option>{grades.map((grade) => <option key={grade} value={grade}>{grade}</option>)}</select></label>
        <label>Topic<select aria-label="Topic" value={topicFilter} onChange={(event) => { setTopicFilter(event.target.value); setIndex(0); }}><option value="All">All topics</option>{topics.map((topic) => <option key={topic} value={topic}>{topic}</option>)}</select></label>
      </div>}
      {!sessionQuestions.length && <Empty title="No matching System Bank questions">Adjust the locale, grade, or topic filters to see available questions.</Empty>}
      {sessionQuestions.length > 0 && <>
      <div className="lesson-workspace practice-workspace">
        <section className="lesson-workspace__theory">
          <span className="eyebrow">
            {submitted ? "01 / QUICK REVIEW" : uiText("01 / PRACTICE QUESTION", "01 / CÂU HỎI LUYỆN TẬP")}
          </span>
          <h2>{q.topic}</h2>
          <div className={`lesson-summary ${submitted ? "" : "practice-review-placeholder"}`}>
            {submitted ? (
              <>
                <b>KEY POINT</b>
                <p>{checkResult?.explanation || "Review the concept, then try the next question."}</p>
              </>
            ) : (
              <>
                <b>{uiText("EXPLANATION AVAILABLE AFTER SUBMIT", "GIẢI THÍCH SẼ HIỆN SAU KHI NỘP")}</b>
                <p>{uiText("Your explanation will appear here after you submit your answer.", "Phần giải thích sẽ xuất hiện tại đây sau khi bạn nộp câu trả lời.")}</p>
              </>
            )}
          </div>
          <div className="lesson-theory-copy">
            <h3>Practice routine</h3>
            <p>
              Read the question carefully, compare each option, then choose the
              answer that best fits the concept.
            </p>
          </div>
          <div className="lesson-formula-callout">
            <span className="eyebrow">SESSION PROGRESS</span>
            <p className="studio-mono">
              {index + 1} / {sessionQuestions.length} questions
            </p>
            <div className="studio-progress">
              <i
                style={{
                  width: `${((index + 1) / sessionQuestions.length) * 100}%`,
                }}
              />
            </div>
          </div>
        </section>
        <section className="lesson-workspace__practice">
          <div className="lesson-pane-heading">
            <span className="eyebrow">02 / PRACTICE QUESTION</span>
            <Badge>{q.topic}</Badge>
          </div>
          <h2 className="studio-question-title">{q.question}</h2>
          <div className="lesson-workspace__options">
            {options.map((choice, i) => (
              <button
                type="button"
                key={choice}
                className={`lesson-workspace__option ${submitted && i === checkResult?.correctAnswer ? "is-correct" : ""}`}
                aria-pressed={selected === i}
                disabled={submitted}
                onClick={() => {
                  if (submissionScrollY.current === null) submissionScrollY.current = window.scrollY;
                  setSelected(i);
                }}
              >
                <kbd>{i + 1}</kbd>
                <span>{choice}</span>
                {submitted && i === checkResult?.correctAnswer && (
                  <b className="option-result">CORRECT</b>
                )}
              </button>
            ))}
          </div>
          {submitted && (
            <div
              className={`lesson-feedback ${checkResult?.correct ? "is-correct" : "is-incorrect"}`}
              role="status"
            >
              <b>{checkResult?.correct ? "Correct" : "Review this concept"}</b>
              <p>{checkResult?.explanation}</p>
            </div>
          )}
          {checkError && <p className="form-error" role="alert">{checkError}</p>}
          <button
            type="button"
            className="lesson-workspace__submit"
            disabled={checking || (!submitted && selected === null)}
            onClick={submitted ? next : async () => {
              if (selected === null || checking) return;
              if (submissionScrollY.current === null) submissionScrollY.current = window.scrollY;
              setChecking(true); setCheckError("");
              try {
                const result = q.isSystemBankQuestion
                  ? IS_AWS_MODE
                    ? await workspaceMutations.checkPracticeQuestion(q.id, selected)
                    : {
                        correct: q.choices?.[selected] === q.correctAnswer,
                        correctAnswer: q.choices?.indexOf(q.correctAnswer) ?? -1,
                        explanation: q.explanation || "",
                      }
                  : IS_AWS_MODE ? await workspaceMutations.checkPracticeQuestion(q.id, selected) : await checkDemoAnswer("practiceQuestions", q.id, selected);
                setCheckResult(result); setSubmitted(true);
              } catch (error) { setCheckError(error.message || "Could not check this answer."); }
              finally { setChecking(false); }
            }}
          >
            {submitted
              ? index === sessionQuestions.length - 1
                ? "FINISH PRACTICE [Enter]"
                : "NEXT QUESTION [Enter] →"
              : "SUBMIT [Enter]"}
          </button>
          <p
            className="lesson-shortcut-hint"
            data-testid="practice-shortcut-hint"
          >
            {uiText("Press", "Nhấn")} <kbd>1</kbd>–<kbd>{options.length}</kbd>{" "}
            {uiText("to choose", "để chọn")} · <kbd>Enter</kbd>{" "}
            {uiText("to submit or advance", "để nộp hoặc chuyển câu")}
          </p>
        </section>
      </div>
      </>}
      </>}
      {practiceMode === "code-lab" && <CodeExerciseWorkspace exerciseId="practice:foundations" prompt={uiText("Write a greet function that accepts a name and returns a friendly Hello greeting.", "Viết hàm greet nhận tên và trả về lời chào Hello thân thiện.")} onComplete={(value) => completePractice(value)} context={{ topic: uiText("Functions and return values", "Hàm và giá trị trả về") }} />}
    </div>
  );
}
export function Quizzes() {
  const { state } = useDemo();
  const t = useUiText();
  const [activeDomain, setActiveDomain] = useState("All");
  const domains = [...new Set(paths.map((path) => path.domain))];
  const visibleQuizzes = quizzes.filter((quiz) => {
    const path = findPath(quiz.pathId);
    return activeDomain === "All" || path?.domain === activeDomain;
  });
  const domainLabel = (domain) => {
    if (domain === "All") return t("All topics", "Tất cả chủ đề");
    const translations = {
      "Web Development": "Phát triển web",
      "General Programming": "Lập trình tổng quát",
      "Mobile Development": "Phát triển ứng dụng di động",
    };
    return t(domain, translations[domain] || domain);
  };
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t("KNOWLEDGE CHECKPOINTS", "BÀI KIỂM TRA KIẾN THỨC")}
          </span>
          <h1>
            {t(
              "Put your learning to the test.",
              "Kiểm tra kiến thức bạn đã học.",
            )}
          </h1>
          <p>
            {t(
              "Short, focused quizzes tied to each learning path.",
              "Bài kiểm tra ngắn gọn gắn với từng lộ trình học.",
            )}
          </p>
        </div>
      </div>
      <div
        className="quiz-catalog-filters"
        role="group"
        aria-label={t(
          "Filter quizzes by topic",
          "Lọc bài kiểm tra theo chủ đề",
        )}
      >
        {["All", ...domains].map((domain) => (
          <button
            type="button"
            key={domain}
            aria-pressed={activeDomain === domain}
            onClick={() => setActiveDomain(domain)}
          >
            {domainLabel(domain)}
          </button>
        ))}
      </div>
      {visibleQuizzes.length ? (
        <div className="quiz-list">
          {visibleQuizzes.map((q) => {
            const path = findPath(q.pathId);
            const result = state.quizResults[q.id];
            return (
              <Card key={q.id} className="quiz-row">
                <div className="mini-icon" style={{ background: path.color }}>
                  {pathIcon(path.id)}
                </div>
                <div>
                  <Badge>{t(q.difficulty, "Cơ bản")}</Badge>
                  <h2>{q.title}</h2>
                  <p>
                    {q.questions.length} {t("questions", "câu hỏi")} ·{" "}
                    {path.title}
                  </p>
                </div>
                {result ? (
                  <div className="quiz-status">
                    <b>
                      {result.score}/{result.total}
                    </b>
                    <small>{t("Latest score", "Điểm gần nhất")}</small>
                  </div>
                ) : (
                  <div className="quiz-status">
                    <b>—</b>
                    <small>{t("Not attempted", "Chưa làm")}</small>
                  </div>
                )}
                <Button to={`/quizzes/${q.id}`}>
                  {result
                    ? t("Try again", "Làm lại")
                    : t("Start quiz", "Bắt đầu")}{" "}
                  →
                </Button>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="quiz-catalog-empty">
          <Empty
            title={t(
              "No quizzes in this topic",
              "Chưa có bài kiểm tra trong chủ đề này",
            )}
          >
            {t(
              "Choose another topic filter to see available quizzes.",
              "Hãy chọn bộ lọc chủ đề khác để xem bài kiểm tra hiện có.",
            )}
          </Empty>
        </Card>
      )}
    </>
  );
}
export function QuizAttempt() {
  const { quizId } = useParams();
  const quiz = quizzes.find((q) => q.id === quizId);
  const { saveQuiz, persistenceStatus, persistenceError } = useDemo();
  const nav = useNavigate();
  const [index, setIndex] = useState(0),
    [answers, setAnswers] = useState({}),
    [showSummary, setShowSummary] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const quizRef = useRef(quiz);
  quizRef.current = quiz;
  const indexRef = useRef(index);
  indexRef.current = index;
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const submit = async () => {
    if (!quiz || saving) return;
    if (Object.keys(answersRef.current).length < quiz.questions.length) return;
    const result = IS_AWS_MODE ? null : await gradeDemoQuizAttempt(quiz, answersRef.current);
    setSaving(true);
    const saved = await saveQuiz(quiz.id, result?.score ?? 0, result?.total ?? quiz.questions.length, answersRef.current);
    setSaving(false);
    if (saved?.error) { setSubmitError(saved.error); return; }
    setSubmitError("");
    nav(`/quizzes/${quiz.id}/result`, {
      state: { answers: answersRef.current, score: saved?.result?.grade?.earned ?? result?.score ?? 0, attempt: saved?.result },
    });
  };
  useEffect(() => {
    const handler = (e) => {
      if (isTypingTarget() || e.metaKey || e.ctrlKey || e.altKey) return;
      const currentQ = quizRef.current?.questions[indexRef.current];
      if (!currentQ) return;
      if (e.key === "Enter") {
        if (answersRef.current[currentQ.id] === undefined) return;
        if (
          indexRef.current === quizRef.current.questions.length - 1 &&
          Object.keys(answersRef.current).length <
            quizRef.current.questions.length
        )
          return;
        e.preventDefault();
        if (indexRef.current < quizRef.current.questions.length - 1)
          setIndex((current) => current + 1);
        else submit();
        return;
      }
      const choiceCount = currentQ.choices?.length || 0;
      const idx = choiceIndexFromKey(e, choiceCount);
      if (idx >= 0) {
        e.preventDefault();
        setAnswers((prev) => ({ ...prev, [currentQ.id]: idx }));
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [submit]);
  if (!quiz)
    return (
      <Empty title="Quiz not found">Choose a quiz from the catalogue.</Empty>
    );
  if (persistenceStatus === "initializing") return <Empty title="Loading quiz workspace">Your quiz history is being loaded.</Empty>;
  if (persistenceStatus === "blocked") return <Empty title="Quiz workspace unavailable">{persistenceError?.message || "Your quiz workspace could not be loaded."}</Empty>;
  const q = quiz.questions[index];
  const path = findPath(quiz.pathId);
  const contextLesson =
    findPath(quiz.pathId)?.lessons.find((lesson) => lesson.id === q.lessonId) ||
    path?.lessons[0];
  return (
    <div className="attempt lesson-studio-page">
      <Link className="back-link" to="/quizzes">
        ← Quiz catalogue
      </Link>
      <div className="lesson-studio-heading">
        <div>
          <span className="eyebrow">QUIZ STUDIO · {quiz.title}</span>
          <h1>{quiz.title}</h1>
        </div>
        <span className="studio-mono">
          {index + 1} / {quiz.questions.length}
        </span>
      </div>
      <div className="studio-progress quiz-progress">
        <i
          style={{ width: `${((index + 1) / quiz.questions.length) * 100}%` }}
        />
      </div>
      <div className="lesson-workspace">
        <section className="lesson-workspace__theory">
          <div className="lesson-pane-heading">
            <span className="eyebrow">01 / REVIEW NOTES</span>
            <button
              type="button"
              className="summary-toggle"
              aria-expanded={showSummary}
              onClick={() => setShowSummary((value) => !value)}
            >
              TL;DR {showSummary ? "−" : "+"}
            </button>
          </div>
          <h2>{path?.title}</h2>
          <p>{path?.description}</p>
          {contextLesson && (
            <>
              <div className="lesson-theory-copy">
                <h3>{contextLesson.title}</h3>
                <p>{contextLesson.content}</p>
              </div>
              {showSummary && (
                <div className="lesson-summary">
                  <b>KEY IDEA</b>
                  <p>
                    {contextLesson.summary || contextLesson.content}
                  </p>
                </div>
              )}
              {contextLesson.example && (
                <div className="lesson-example">
                  <span className="eyebrow">WORKED EXAMPLE</span>
                  <div className="lesson-example__problem">
                    {contextLesson.example.problem}
                  </div>
                  <ol>
                    {contextLesson.example.steps.map((step, stepIndex) => (
                      <li key={stepIndex}>{step}</li>
                    ))}
                  </ol>
                  <strong>{contextLesson.example.result}</strong>
                </div>
              )}
              <div className="lesson-formula-callout">
                <span className="eyebrow">FORMULA / REMEMBER</span>
                <p>
                  {contextLesson.formula || contextLesson.content}
                </p>
              </div>
            </>
          )}
          <div className="lesson-pane-progress">
            <span>QUESTIONS ANSWERED</span>
            <b className="studio-mono">
              {Object.keys(answers).length} / {quiz.questions.length}
            </b>
          </div>
        </section>
        <section className="lesson-workspace__practice">
          <div className="lesson-pane-heading">
            <span className="eyebrow">02 / QUESTION {index + 1}</span>
            <span className="studio-mono">{quiz.difficulty.toUpperCase()}</span>
          </div>
          <h2 className="studio-question-title">{q.question}</h2>
          <div className="lesson-workspace__options">
            {q.choices.slice(0, 4).map((choice, i) => (
              <button
                type="button"
                key={choice}
                className="lesson-workspace__option"
                aria-pressed={answers[q.id] === i}
                onClick={() =>
                  setAnswers((current) => ({ ...current, [q.id]: i }))
                }
              >
                <kbd>{i + 1}</kbd>
                <span>{choice}</span>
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
          </div>
          {submitError && <p className="form-error" role="alert">{submitError}</p>}
          <button
            type="button"
            className="lesson-workspace__submit"
            disabled={saving ||
              answers[q.id] === undefined ||
              (index === quiz.questions.length - 1 &&
                Object.keys(answers).length < quiz.questions.length)
            }
            onClick={
              index < quiz.questions.length - 1
                ? () => setIndex(index + 1)
                : submit
            }
          >
            {saving ? "SAVING ATTEMPT…" : index < quiz.questions.length - 1
              ? "NEXT QUESTION [Enter] →"
              : "SUBMIT QUIZ [Enter]"}
          </button>
          <p className="lesson-shortcut-hint">
            Press <kbd>1</kbd>–<kbd>4</kbd> to choose · <kbd>Enter</kbd> to
            advance
          </p>
        </section>
      </div>
    </div>
  );
}
export function QuizResult() {
  const { quizId } = useParams();
  const quiz = quizzes.find((q) => q.id === quizId);
  const nav = useNavigate();
  const location = useLocation();
  const { state, persistenceStatus, persistenceError } = useDemo();
  const [demoKeys, setDemoKeys] = useState(null);
  useEffect(() => {
    if (!IS_AWS_MODE) loadDemoAnswerKeys().then(setDemoKeys).catch(() => setDemoKeys(null));
  }, []);
  const savedAttempt = location.state?.attempt;
  const result = savedAttempt ? {
    score: savedAttempt.grade?.earned ?? savedAttempt.score ?? location.state?.score ?? 0,
    total: savedAttempt.grade?.possible ?? savedAttempt.total ?? quiz?.questions.length ?? 0,
    date: savedAttempt.createdAt || savedAttempt.date,
    answers: savedAttempt.answers || location.state?.answers || {},
  } : state.quizResults[quizId];
  const answers = location.state?.answers || result?.answers || {};
  if (persistenceStatus === "initializing") return <Empty title="Loading quiz result">Your saved quiz attempts are being loaded.</Empty>;
  if (persistenceStatus === "blocked") return <Empty title="Quiz result unavailable">{persistenceError?.message || "Your quiz history could not be loaded."}</Empty>;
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
            : "Your result is saved. Review the explanations, then retry when ready."}
        </p>
        <Button onClick={() => nav(`/quizzes/${quizId}`)}>Retry quiz</Button>
        <Button variant="secondary" to="/quizzes">
          All quizzes
        </Button>
      </div>
      {!IS_AWS_MODE && demoKeys && <><h2>Answer review</h2><div className="review-list">
        {quiz.questions.map((q, i) => {
          const answer = answers[q.id];
          const key = demoKeys.quizQuestions[q.id];
          const correct = answer === key?.answer;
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
                  <b>Correct answer: {q.choices[key?.answer]}</b> · {key?.explanation}
                </small>
              </div>
            </Card>
          );
        })}
      </div></>}
    </div>
  );
}
export function Progress() {
  const { state, persistenceStatus, persistenceError } = useDemo();
  const lessons = Object.values(state.progress).reduce(
    (n, a) => n + a.length,
    0,
  );
  const completedQuizzes = Object.keys(state.quizResults).length;
  const activeTracks = paths.filter((path) => pathPercent(state, path) > 0);
  const availableTracks = paths.filter(
    (path) => pathPercent(state, path) === 0,
  );
  if (persistenceStatus === "initializing") return <Empty title="Loading your progress">Your learning records are being loaded.</Empty>;
  if (persistenceStatus === "blocked") return <Empty title="Progress unavailable">{persistenceError?.message || "Your learning progress could not be loaded. Please try again."}</Empty>;
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">YOUR PROGRESS</span>
          <h1>A clear view of your journey.</h1>
          <p>Progress is a record of practice—not a race.</p>
        </div>
      </div>
      <div className="progress-overview">
        <Card className="progress-summary">
          <h2>Learning summary</h2>
          <dl>
            <div>
              <dt>Lessons completed</dt>
              <dd>{lessons}</dd>
            </div>
            <div>
              <dt>Quizzes completed</dt>
              <dd>{completedQuizzes}</dd>
            </div>
            <div>
              <dt>XP collected</dt>
              <dd>{state.xp.toLocaleString()}</dd>
            </div>
          </dl>
        </Card>
        <Card className="active-tracks">
          <h2>Active tracks</h2>
          {activeTracks.length ? (
            <div className="track-list">
              {activeTracks.map((path) => {
                const progress = pathPercent(state, path);
                return (
                  <Link
                    className="track-row is-active"
                    key={path.id}
                    to={`/learning-paths/${path.id}`}
                  >
                    <span>
                      <b>{path.title}</b>
                      <small>
                        {(state.progress[path.id] || []).length}/
                        {path.lessons.length} lessons complete
                      </small>
                    </span>
                    <strong>{progress}%</strong>
                    <span className="track-progress">
                      <i style={{ width: `${progress}%` }} />
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="progress-empty">
              Start a learning path to see your active tracks here.
            </p>
          )}
        </Card>
      </div>
      <section
        className="available-tracks"
        aria-labelledby="assignment-results-heading"
      >
        <div className="section-head compact">
          <div>
            <span className="eyebrow">ASSESSED WORK</span>
            <h2 id="assignment-results-heading">Assignment results</h2>
          </div>
        </div>
        {state.assignmentSubmissions.filter(
          (submission) =>
            submission.studentEmail ===
              state.profile.email?.trim().toLowerCase() &&
            submission.status !== "in_progress",
        ).length ? (
          <div className="track-list">
            {state.assignmentSubmissions
              .filter(
                (submission) =>
                  submission.studentEmail ===
                    state.profile.email?.trim().toLowerCase() &&
                  submission.status !== "in_progress",
              )
              .sort(
                (a, b) =>
                  new Date(b.updatedAt || b.submittedAt) -
                  new Date(a.updatedAt || a.submittedAt),
              )
              .map((submission) => {
                const assignment = state.assignments.find(
                  (item) => item.id === submission.assignmentId,
                );
                return (
                  <Card key={submission.id} className="track-row">
                    <span>
                      <b>{assignment?.title || "Assignment"}</b>
                      <small>
                        {submission.status === "graded"
                          ? "Graded"
                          : "Awaiting teacher review"}{" "}
                        ·{" "}
                        {new Date(submission.submittedAt).toLocaleDateString()}
                      </small>
                    </span>
                    <strong>
                      {submission.score === null
                        ? "Pending"
                        : `${submission.score}/${submission.totalPoints}`}
                    </strong>
                  </Card>
                );
              })}
          </div>
        ) : (
          <p className="progress-empty">
            Completed assignment results will appear here.
          </p>
        )}
      </section>
      <section className="available-tracks" aria-labelledby="quiz-attempt-history-heading">
        <div className="section-head compact"><div><span className="eyebrow">ASSESSMENT HISTORY</span><h2 id="quiz-attempt-history-heading">Quiz attempt history</h2></div></div>
        {(state.quizAttempts || []).length ? <div className="track-list">{state.quizAttempts.slice(0, 10).map((attempt) => <Card key={attempt.id} className="track-row"><span><b>{attempt.quizTitle || quizzes.find((quiz) => quiz.id === attempt.quizId)?.title || "Quiz"}</b><small>{new Date(attempt.createdAt || attempt.date).toLocaleString()}</small></span><strong>{attempt.grade?.earned ?? attempt.score ?? 0}/{attempt.grade?.possible ?? attempt.total ?? 0}</strong></Card>)}</div> : <p className="progress-empty">Your quiz attempts will appear here after you submit a quiz.</p>}
      </section>
      <section className="available-tracks">
        <div className="section-head compact">
          <div>
            <span className="eyebrow">READY WHEN YOU ARE</span>
            <h2>Available tracks</h2>
          </div>
          <span>{availableTracks.length} paths</span>
        </div>
        <div className="available-track-grid">
          {availableTracks.map((path) => (
            <Link
              className="available-track"
              key={path.id}
              to={`/learning-paths/${path.id}`}
            >
              <span>{pathIcon(path.id)}</span>
              <b>{path.title}</b>
              <small>
                {path.lessons.length} lessons · {path.duration}
              </small>
            </Link>
          ))}
          {!availableTracks.length && (
            <p className="progress-empty">
              You have started every available learning path.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
export function History() {
  const { state, deleteActivities, persistenceStatus, persistenceError, retryWorkspaceLoad } = useDemo();
  const t = useUiText();
  const [nameFilter, setNameFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [activityFilter, setActivityFilter] = useState("all");
  const [selectedActivities, setSelectedActivities] = useState(() => new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const topics = [
    ...new Set([
      ...practiceQuestions.map((question) => question.topic),
      ...state.history.map((activity) => activity.topic).filter(Boolean),
    ]),
  ];
  const activityTypes = [...new Set(state.history.map((item) => item.label))];
  const filteredActivities = state.history
    .map((activity, index) => ({ activity, index }))
    .filter(({ activity }) => {
      const nameMatch =
        !nameFilter ||
        activity.label.toLowerCase().includes(nameFilter.toLowerCase()) ||
        (activity.detail || "")
          .toLowerCase()
          .includes(nameFilter.toLowerCase());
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
        !dateFilter || String(activity.date || "").slice(0, 10) === dateFilter;
      const activityMatch =
        activityFilter === "all" || activity.label === activityFilter;
      return nameMatch && topicMatch && dateMatch && activityMatch;
    });
  const allFilteredSelected =
    filteredActivities.length > 0 &&
    filteredActivities.every(({ activity }) =>
      selectedActivities.has(activity),
    );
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
    if (deleting || !selectedActivities.size) return;
    setDeleting(true);
    setDeleteError("");
    Promise.resolve(deleteActivities([...selectedActivities]))
      .then((result) => {
        if (result?.error) {
          setDeleteError(result.error);
          return;
        }
        setSelectedActivities(new Set());
        setConfirmDelete(false);
      })
      .catch((error) => setDeleteError(error?.message || t("History could not be deleted. Please try again.", "Không thể xóa lịch sử. Vui lòng thử lại.")))
      .finally(() => setDeleting(false));
  };
  const clearFilters = () => {
    setNameFilter("");
    setTopicFilter("");
    setDateFilter("");
  };

  return (
    <>
      <div className="page-title studio-page-heading">
        <div>
          <span className="eyebrow">
            {t("LEARNING LEDGER", "NHẬT KÝ HỌC TẬP")}
          </span>
          <h1>{t("Every step, recorded.", "Ghi lại từng bước tiến bộ.")}</h1>
          <p>
            {t(
              "Review lesson activity, quiz attempts, and saved results.",
              "Xem lại hoạt động học, lần làm bài kiểm tra và kết quả đã lưu.",
            )}
          </p>
        </div>
      </div>
      {persistenceStatus === "initializing" ? (
        <Empty title={t("Loading your history", "Đang tải lịch sử")}>
          {t(
            "Please wait while your data loads.",
            "Vui lòng chờ trong khi dữ liệu được tải.",
          )}
        </Empty>
      ) : persistenceStatus === "blocked" ? (
        <div className="form-error" role="alert"><h2>{t("History is unavailable", "Lịch sử hiện không khả dụng")}</h2><p>{persistenceError?.message || t("Your learning history could not be loaded. Please check your connection and try again.", "Không thể tải lịch sử học tập. Vui lòng kiểm tra kết nối và thử lại.")}</p><button type="button" className="button secondary" onClick={retryWorkspaceLoad}>{t("Retry", "Thử lại")}</button></div>
      ) : state.history.length ? (
        <>
          <div className="history-filters">
            <input
              type="search"
              value={nameFilter}
              onChange={(event) => setNameFilter(event.target.value)}
              placeholder={t(
                "Search by activity or detail",
                "Tìm theo hoạt động hoặc chi tiết",
              )}
              aria-label={t(
                "Search history by activity or detail",
                "Tìm lịch sử theo hoạt động hoặc chi tiết",
              )}
            />
            <input
              type="date"
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value)}
              aria-label={t("Search by date", "Tìm theo ngày")}
            />
            <select
              value={topicFilter}
              onChange={(event) => setTopicFilter(event.target.value)}
              aria-label={t("Search by topic", "Tìm theo chủ đề")}
            >
              <option value="">{t("All topics", "Tất cả chủ đề")}</option>
              {topics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>
            <select
              value={activityFilter}
              onChange={(event) => setActivityFilter(event.target.value)}
              aria-label={t(
                "Filter history by activity type",
                "Lọc lịch sử theo loại hoạt động",
              )}
            >
              <option value="all">
                {t("All activity types", "Tất cả loại hoạt động")}
              </option>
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
                {t("Clear", "Xóa bộ lọc")}
              </button>
            )}
          </div>
          <div className="history-toolbar">
            <Button
              variant="secondary"
              onClick={toggleFilteredSelection}
              disabled={!filteredActivities.length}
            >
              {allFilteredSelected
                ? t("Deselect filtered", "Bỏ chọn kết quả lọc")
                : t("Select all filtered", "Chọn tất cả kết quả lọc")}
            </Button>{" "}
            <Button
              variant="ghost"
              onClick={() => {
                setSelectedActivities(new Set());
                setConfirmDelete(false);
              }}
              disabled={!selectedActivities.size}
            >
              {t("Clear selection", "Bỏ chọn")}
            </Button>
            <span aria-live="polite">
              {selectedActivities.size} {t("selected", "đã chọn")}
            </span>{" "}
            <Button
              variant="secondary"
              onClick={() => setConfirmDelete(true)}
              disabled={!selectedActivities.size}
            >
              {t("Delete selected", "Xóa mục đã chọn")}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setSelectedActivities(new Set(state.history));
                setConfirmDelete(true);
              }}
              disabled={!state.history.length}
            >
              {t("Clear history", "Xóa lịch sử")}
            </Button>
          </div>
          {confirmDelete && (
            <div
              className="history-delete-confirm"
              role="alertdialog"
              aria-label={t("Confirm history deletion", "Xác nhận xóa lịch sử")}
            >
              <p>
                {t(
                  `Delete ${selectedActivities.size} selected history record${selectedActivities.size === 1 ? "" : "s"}?`,
                  `Xóa ${selectedActivities.size} mục lịch sử đã chọn?`,
                )}
              </p>
              <Button onClick={removeSelected} disabled={deleting}>
                {deleting ? t("Deleting…", "Đang xóa…") : t("Confirm delete", "Xác nhận xóa")}
              </Button>{" "}
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                {t("Cancel", "Hủy")}
              </Button>
            </div>
          )}
          {deleteError && <p className="form-error history-delete-error" role="alert">{deleteError}</p>}
          {filteredActivities.length ? (
            <Card className="history-list studio-history-ledger">
              {filteredActivities.map(({ activity, index }) => {
                const scoreMatch = (activity.detail || "").match(
                  /(?:scored|score:?)[\s]*(\d+)\s*\/\s*(\d+)/i,
                );
                const score =
                  Number.isFinite(activity.score) &&
                  Number.isFinite(activity.total)
                    ? `${activity.score}/${activity.total}`
                    : scoreMatch
                      ? `${scoreMatch[1]}/${scoreMatch[2]}`
                      : null;
                return (
                  <div
                    className="history-entry"
                    key={`${activity.id}-${index}`}
                  >
                    <input
                      className="history-entry-checkbox"
                      type="checkbox"
                      checked={selectedActivities.has(activity)}
                      onChange={() => toggleSelection(activity)}
                      aria-label={`Select ${activity.label} record`}
                    />
                    <span className="ledger-state">✓</span>
                    <div>
                      <b>{activity.label}</b>
                      <p>
                        {activity.detail ||
                          t(
                            "PlavSky activity",
                            "Hoạt động PlavSky",
                          )}
                      </p>
                    </div>
                    {score && (
                      <strong className="history-score">{score}</strong>
                    )}
                    <time className="studio-mono">
                      {new Date(activity.date).toLocaleString()}
                    </time>
                  </div>
                );
              })}
            </Card>
          ) : (
            <Empty
              title={t(
                "No matching activity",
                "Không tìm thấy hoạt động phù hợp",
              )}
            >
              {t(
                "Try different search terms or filters.",
                "Hãy thử từ khóa hoặc bộ lọc khác.",
              )}
            </Empty>
          )}
        </>
      ) : (
        <Empty title={t("No activity yet", "Chưa có hoạt động nào")}>
          {t(
            "Your lessons and quiz results will appear here as you learn.",
            "Bài học và kết quả kiểm tra sẽ xuất hiện tại đây khi bạn học.",
          )}
        </Empty>
      )}
    </>
  );
}
export function Profile() {
  const { state, setState, updateCurrentProfile, persistenceStatus, logout } =
    useDemo();
  const navigate = useNavigate();
  const { signOut, refreshProfile } = useAuth();
  const [form, setForm] = useState(null);
  const [isDirty, setIsDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (persistenceStatus === "initializing" || isDirty) return;
    setForm({ ...state.profile });
  }, [persistenceStatus, state.profile, isDirty]);

  const save = async (e) => {
    e.preventDefault();
    if (persistenceStatus === "initializing" || !form) return;
    const updatedProfile = { ...form };
    const result = await updateCurrentProfile(updatedProfile);
    if (result.error) {
      setError(result.error);
      setSaved(false);
      return;
    }
    setError("");
    if (IS_AWS_MODE) await refreshProfile();
    setForm({ ...state.profile, ...(result.profile || {}), name: result.profile?.name || updatedProfile.name.trim() });
    setIsDirty(false);
    setSaved(true);
  };
  const handleLogout = async () => {
    try {
      await signOut();
    } catch {
      /* Clear the local workspace even if the provider is unreachable. */
    }
    logout();
    navigate("/login", { replace: true });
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
          <span className="eyebrow">ACCOUNT & PREFERENCES</span>
          <h1>Account & Preferences</h1>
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
                <StudentIdDisplay studentId={state.profile.studentId} compact />
              )}
              {state.profile.role === "Student" && (
                <div className="profile-xp-summary">
                  <b>{state.xp}</b>
                  <span>XP earned</span>
                </div>
              )}
              <Button
                className="profile-logout"
                type="button"
                variant="secondary"
                onClick={handleLogout}
              >
                Log out
              </Button>
            </>
          )}
        </Card>
        <Card>
          <h2>Account details</h2>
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
                Email identifies this account and cannot be changed here.
              </small>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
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
                    : "Profile saved."}
                </p>
              )}
              <div className="profile-form-actions">
                <Button type="submit">Save changes</Button>
              </div>
            </form>
          )}
        </Card>
        <Card className="settings profile-preferences">
          <h2>Learning preferences</h2>
          <label className="toggle">
            <input
              type="checkbox"
              checked={Boolean(state.preferences?.reminders)}
              onChange={(event) =>
                setState((current) => ({
                  ...current,
                  preferences: {
                    ...current.preferences,
                    reminders: event.target.checked,
                  },
                }))
              }
            />
            <span />
            <div>
              <b>Learning reminders</b>
              <small>Show gentle prompts while you learn.</small>
            </div>
          </label>
          <label className="toggle">
            <input
              type="checkbox"
              checked={Boolean(state.preferences?.compact)}
              onChange={(event) =>
                setState((current) => ({
                  ...current,
                  preferences: {
                    ...current.preferences,
                    compact: event.target.checked,
                  },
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
            ⓘ Preferences apply to this account.
          </div>
        </Card>
      </div>
    </div>
  );
}
