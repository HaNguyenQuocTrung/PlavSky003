import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
import { useDemo } from "../context/DemoContext";

const blankQuestion = {
  type: "Multiple Choice",
  question: "",
  choices: ["", "", ""],
  correctAnswer: "",
  explanation: "",
  subject: "",
  level: "",
  topic: "",
  difficulty: "Easy",
  tags: [],
};
const types = ["Multiple Choice", "True / False", "Short Answer"];
const difficulties = ["Easy", "Medium", "Hard"];

function QuestionEditor({ initialQuestion, onSave, onCancel }) {
  const [form, setForm] = useState(() => ({
    ...blankQuestion,
    ...initialQuestion,
    choices:
      initialQuestion?.type === "True / False"
        ? ["True", "False"]
        : initialQuestion?.choices?.length
          ? initialQuestion.choices
          : blankQuestion.choices,
    tags: initialQuestion?.tags || [],
  }));
  const [tagText, setTagText] = useState(
    (initialQuestion?.tags || []).join(", "),
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const change = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  const submit = (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const result = onSave({
      ...form,
      tags: tagText.split(",").map((tag) => tag.trim()).filter(Boolean),
      choices:
        form.type === "Multiple Choice"
          ? form.choices
          : form.type === "True / False"
            ? ["True", "False"]
            : [],
    });
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.success) setNotice("Question saved.");
  };
  const correctAnswerLabel =
    form.type === "Short Answer" ? "Accepted answer" : "Correct answer";
  return (
    <Card className="question-editor">
      <h2>{initialQuestion ? "Edit question" : "Create a question"}</h2>
      <form onSubmit={submit} noValidate>
        <div className="question-editor-grid">
          <label>
            Question type
            <select
              value={form.type}
              onChange={(event) => {
                const type = event.target.value;
                setForm((current) => ({
                  ...current,
                  type,
                  choices:
                    type === "True / False"
                      ? ["True", "False"]
                      : type === "Multiple Choice"
                        ? current.choices.length > 1
                          ? current.choices
                          : ["", "", ""]
                        : [],
                  correctAnswer:
                    type === "True / False" &&
                    !["True", "False"].includes(current.correctAnswer)
                      ? "True"
                      : "",
                }));
              }}
            >
              {types.map((type) => <option key={type}>{type}</option>)}
            </select>
          </label>
          <label>
            Subject or programming language
            <input
              value={form.subject}
              onChange={(event) => change("subject", event.target.value)}
              maxLength={100}
              required
            />
          </label>
          <label>
            Learning level / grade
            <input
              value={form.level}
              onChange={(event) => change("level", event.target.value)}
              maxLength={100}
              placeholder="Optional"
            />
          </label>
          <label>
            Topic
            <input
              value={form.topic}
              onChange={(event) => change("topic", event.target.value)}
              maxLength={100}
              required
            />
          </label>
          <label>
            Difficulty
            <select
              value={form.difficulty}
              onChange={(event) => change("difficulty", event.target.value)}
            >
              {difficulties.map((difficulty) => (
                <option key={difficulty}>{difficulty}</option>
              ))}
            </select>
          </label>
          <label>
            Tags (comma-separated)
            <input
              value={tagText}
              onChange={(event) => setTagText(event.target.value)}
              maxLength={300}
              placeholder="variables, loops"
            />
          </label>
        </div>
        <label>
          Question text
          <textarea
            value={form.question}
            onChange={(event) => change("question", event.target.value)}
            maxLength={2000}
            rows={3}
            required
          />
        </label>
        {form.type === "Multiple Choice" && (
          <fieldset className="question-choice-editor">
            <legend>Answer options</legend>
            {form.choices.map((choice, index) => (
              <div className="question-choice-input" key={index}>
                <label>
                  Option {index + 1}
                  <input
                    value={choice}
                    maxLength={500}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        choices: current.choices.map((item, itemIndex) =>
                          itemIndex === index ? event.target.value : item,
                        ),
                      }))
                    }
                  />
                </label>
                {form.choices.length > 2 && (
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Remove option ${index + 1}`}
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        choices: current.choices.filter(
                          (_, itemIndex) => itemIndex !== index,
                        ),
                        correctAnswer:
                          current.correctAnswer === choice
                            ? ""
                            : current.correctAnswer,
                      }))
                    }
                  >
                    Remove
                  </Button>
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                setForm((current) => ({
                  ...current,
                  choices: [...current.choices, ""],
                }))
              }
            >
              Add option
            </Button>
          </fieldset>
        )}
        {form.type === "True / False" && (
          <p className="muted">Options: True and False</p>
        )}
        <label>
          {correctAnswerLabel}
          {form.type === "Multiple Choice" || form.type === "True / False" ? (
            <select
              value={form.correctAnswer}
              onChange={(event) => change("correctAnswer", event.target.value)}
              required
            >
              <option value="">Select the correct answer</option>
              {(form.type === "True / False"
                ? ["True", "False"]
                : form.choices.filter((choice) => choice.trim())
              ).map((choice, index) => (
                <option key={`${choice}:${index}`} value={choice}>
                  {choice}
                </option>
              ))}
            </select>
          ) : (
            <input
              value={form.correctAnswer}
              onChange={(event) => change("correctAnswer", event.target.value)}
              maxLength={500}
              required
            />
          )}
        </label>
        <label>
          Explanation
          <textarea
            value={form.explanation}
            onChange={(event) => change("explanation", event.target.value)}
            maxLength={2000}
            rows={3}
          />
        </label>
        <div className="question-preview">
          <span className="eyebrow">PREVIEW</span>
          <h3>{form.question.trim() || "Your question will appear here"}</h3>
          <p>
            {form.type}
            {form.subject && ` · ${form.subject}`}
            {form.topic && ` · ${form.topic}`}
            {` · ${form.difficulty}`}
          </p>
          {form.type !== "Short Answer" && (
            <ul>
              {(form.type === "True / False"
                ? ["True", "False"]
                : form.choices.filter((choice) => choice.trim())
              ).map((choice, index) => (
                <li key={`${choice}:${index}`}>
                  {choice}
                  {choice === form.correctAnswer ? " ✓" : ""}
                </li>
              ))}
            </ul>
          )}
          {form.type === "Short Answer" && form.correctAnswer && (
            <p><b>Accepted answer:</b> {form.correctAnswer}</p>
          )}
          {form.explanation && <p>{form.explanation}</p>}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="form-success" role="status">{notice}</p>}
        <div className="question-editor-actions">
          <Button type="submit">{initialQuestion ? "Save changes" : "Save question"}</Button>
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

function QuestionCard({
  question,
  onEdit,
  onArchive,
  admin = false,
}) {
  return (
    <Card className="admin-record question-bank-record">
      <div className="admin-record-heading">
        <span className="badge">{question.type}</span>
        <span className={`feedback-status ${question.archived ? "closed" : "resolved"}`}>
          {question.archived ? "Archived" : "Active"}
        </span>
      </div>
      <h2>{question.question}</h2>
      <p className="question-bank-meta">
        {question.subject} · {question.topic} · {question.difficulty}
        {question.level ? ` · ${question.level}` : ""}
      </p>
      {question.choices?.length > 0 && (
        <ol className="admin-question-options" type="A">
          {question.choices.map((choice, index) => (
            <li key={`${question.id}:${index}`}>
              {choice}
              {choice === question.correctAnswer && (
                <b className="admin-correct-answer"> · Correct</b>
              )}
            </li>
          ))}
        </ol>
      )}
      <p><b>{question.type === "Short Answer" ? "Accepted answer:" : "Correct answer:"}</b> {question.correctAnswer}</p>
      {question.explanation && <p><b>Explanation:</b> {question.explanation}</p>}
      {question.tags?.length > 0 && (
        <div className="question-bank-tags">
          {question.tags.map((tag) => <span key={tag}>{tag}</span>)}
        </div>
      )}
      <div className="admin-feedback-meta">
        {admin && (
          <span>Created by: {question.creator?.name || "Unknown"} · {question.creator?.email || "No email"}</span>
        )}
        <span>Created {new Date(question.createdAt).toLocaleString()}</span>
        <span>Updated {new Date(question.updatedAt).toLocaleString()}</span>
      </div>
      <div className="question-bank-actions">
        <Button type="button" variant="secondary" onClick={() => onEdit(question)}>
          Edit
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => onArchive(question, !question.archived)}
        >
          {question.archived ? "Restore" : "Archive"}
        </Button>
      </div>
    </Card>
  );
}

function BankList({ questions, isAdmin, onEdit, onArchive }) {
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("All");
  const [type, setType] = useState("All");
  const [difficulty, setDifficulty] = useState("All");
  const [status, setStatus] = useState("All");
  const [sort, setSort] = useState("updated");
  const subjects = [...new Set(questions.map((question) => question.subject))].sort();
  const filtered = useMemo(() => {
    const result = questions.filter((question) => {
      const searchable = [
        question.question,
        question.subject,
        question.topic,
        question.correctAnswer,
        question.explanation,
        ...(question.tags || []),
      ].join(" ").toLowerCase();
      return (
        searchable.includes(query.trim().toLowerCase()) &&
        (subject === "All" || question.subject === subject) &&
        (type === "All" || question.type === type) &&
        (difficulty === "All" || question.difficulty === difficulty) &&
        (status === "All" || (status === "Archived") === question.archived)
      );
    });
    return result.sort((a, b) => {
      if (sort === "title") return a.question.localeCompare(b.question);
      const dateKey = sort === "created" ? "createdAt" : "updatedAt";
      return new Date(b[dateKey]).getTime() - new Date(a[dateKey]).getTime();
    });
  }, [questions, query, subject, type, difficulty, status, sort]);
  return (
    <>
      <div className="admin-filters question-bank-filters">
        <label>
          Search
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Question, topic, answer, or tag"
          />
        </label>
        <label>Subject
          <select value={subject} onChange={(event) => setSubject(event.target.value)}>
            <option>All</option>
            {subjects.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>Type
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option>All</option>
            {types.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>Difficulty
          <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
            <option>All</option>
            {difficulties.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>Status
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option>All</option><option>Active</option><option>Archived</option>
          </select>
        </label>
        <label>Sort by
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="updated">Recently updated</option>
            <option value="created">Recently created</option>
            <option value="title">Question text</option>
          </select>
        </label>
      </div>
      {filtered.length === 0 ? (
        <Card>
          <Empty title={questions.length ? "No matching questions" : "No questions yet"}>
            {questions.length
              ? "Try changing the search or filters."
              : "Create a question to start building your reusable bank."}
          </Empty>
        </Card>
      ) : (
        <div className="admin-record-list">
          {filtered.map((question) => (
            <QuestionCard
              key={question.id}
              question={question}
              admin={isAdmin}
              onEdit={onEdit}
              onArchive={onArchive}
            />
          ))}
        </div>
      )}
    </>
  );
}

export function TeacherQuestionBank() {
  const {
    state,
    persistenceStatus,
    createBankQuestion,
    updateBankQuestion,
    setBankQuestionArchived,
  } = useDemo();
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");
  if (!state.authenticated || state.profile.role !== "Teacher")
    return <Navigate to="/dashboard" replace />;
  const email = state.profile.email?.trim().toLowerCase();
  const allQuestions = Array.isArray(state.questionBank) ? state.questionBank : [];
  const questions = allQuestions.filter(
    (question) => question.creator?.email === email,
  );
  const save = (value) => {
    const result = editing && !editing.new
      ? updateBankQuestion(editing.id, value)
      : createBankQuestion(value);
    if (result.success) {
      setEditing(null);
      setMessage(editing ? "Question changes saved." : "Question created.");
    }
    return result;
  };
  const archive = (question, archived) => {
    if (
      !window.confirm(
        archived
          ? "Archive this question? It will be excluded from default assignment selection."
          : "Restore this question to active use?",
      )
    )
      return;
    const result = setBankQuestionArchived(question.id, archived);
    setMessage(result.error || (archived ? "Question archived." : "Question restored."));
  };
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">TEACHER WORKSPACE</span>
          <h1>Question Bank</h1>
          <p>Create reusable questions for future classroom assignments.</p>
        </div>
        {!editing && (
          <Button onClick={() => { setMessage(""); setEditing({ new: true }); }}>
            Create question
          </Button>
        )}
      </div>
      {persistenceStatus !== "ready" && (
        <p className="form-error" role="status">
          Question Bank storage is {persistenceStatus}; changes are unavailable until it is ready.
        </p>
      )}
      {message && <p className="form-success" role="status">{message}</p>}
      {editing && (
        <QuestionEditor
          key={editing.id || "new"}
          initialQuestion={editing.new ? null : editing}
          onSave={save}
          onCancel={() => setEditing(null)}
        />
      )}
      <div className="section-head compact question-bank-list-head">
        <h2>Your questions ({questions.length})</h2>
      </div>
      <BankList
        questions={questions}
        onEdit={setEditing}
        onArchive={archive}
      />
    </>
  );
}

export function AdminQuestionBankManager() {
  const { state, updateBankQuestion, setBankQuestionArchived } = useDemo();
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");
  const questions = Array.isArray(state.questionBank) ? state.questionBank : [];
  const save = (value) => {
    const result = updateBankQuestion(editing.id, value);
    if (result.success) {
      setEditing(null);
      setMessage("Question changes saved.");
    }
    return result;
  };
  const archive = (question, archived) => {
    if (
      !window.confirm(
        archived
          ? "Archive this Teacher question?"
          : "Restore this Teacher question?",
      )
    )
      return;
    const result = setBankQuestionArchived(question.id, archived);
    setMessage(result.error || (archived ? "Question archived." : "Question restored."));
  };
  return (
    <section className="question-bank-admin-section">
      <div className="section-head compact">
        <div>
          <h2>Teacher Question Bank ({questions.length})</h2>
          <p>Manage reusable Teacher questions across the workspace.</p>
        </div>
      </div>
      {message && <p className="form-success" role="status">{message}</p>}
      {editing && (
        <QuestionEditor
          key={editing.id}
          initialQuestion={editing}
          onSave={save}
          onCancel={() => setEditing(null)}
        />
      )}
      <BankList
        questions={questions}
        isAdmin
        onEdit={setEditing}
        onArchive={archive}
      />
    </section>
  );
}
