import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
import { useDemo } from "../context/DemoContext";
import { useUiText } from "../context/SettingsContext";

const blankQuestion = {
  type: "Multiple Choice",
  question: "",
  choices: ["", "", "", ""],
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
  const t = useUiText();
  const [form, setForm] = useState(() => ({
    ...blankQuestion,
    ...initialQuestion,
    choices:
      initialQuestion?.type === "True / False"
        ? ["True", "False"]
        : initialQuestion?.choices?.length
          ? [...initialQuestion.choices, ...Array(Math.max(0, 4 - initialQuestion.choices.length)).fill("")]
          : blankQuestion.choices,
    tags: initialQuestion?.tags || [],
  }));
  const [tagText, setTagText] = useState(
    (initialQuestion?.tags || []).join(", "),
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const handleKeyDown = (event) => { if (event.key === "Escape") onCancel?.(); };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);
  const change = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const result = await onSave({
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
      setError(
        result.error === "Multiple choice options must be unique."
          ? t("Multiple-choice options must be unique. Remove duplicate options before saving.", "Các lựa chọn trắc nghiệm phải khác nhau. Vui lòng xóa lựa chọn trùng lặp trước khi lưu.")
          : result.error,
      );
      return;
    }
    if (result.success) setNotice(t("Question saved.", "Đã lưu câu hỏi."));
  };
  const correctAnswerLabel =
    form.type === "Short Answer" ? t("Accepted answer", "Đáp án được chấp nhận") : t("Correct answer", "Đáp án đúng");
  return (
    <div className="editor-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="question-editor-title" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel?.(); }}>
    <Card className="question-editor editor-modal-window">
      <div className="editor-modal-header">
        <h2 id="question-editor-title">{initialQuestion ? t("Edit question", "Chỉnh sửa câu hỏi") : t("Create a question", "Tạo câu hỏi")}</h2>
        <button className="editor-modal-close" type="button" aria-label={t("Close", "Đóng")} onClick={onCancel}>×</button>
      </div>
      <form className="editor-modal-form" onSubmit={submit} noValidate>
        <div className="editor-modal-body question-editor-body">
        <div className="question-editor-grid">
          <label>
            {t("Question type", "Loại câu hỏi")}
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
                        ? current.choices.length >= 4
                          ? current.choices
                          : [...current.choices, ...Array(4 - current.choices.length).fill("")]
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
            {t("Subject or programming language", "Môn học hoặc ngôn ngữ lập trình")}
            <input
              value={form.subject}
              onChange={(event) => change("subject", event.target.value)}
              maxLength={100}
              required
            />
          </label>
          <label>
            {t("Learning level / grade", "Cấp độ / khối lớp")}
            <input
              value={form.level}
              onChange={(event) => change("level", event.target.value)}
              maxLength={100}
              placeholder={t("Optional", "Không bắt buộc")}
            />
          </label>
          <label>
            {t("Topic", "Chủ đề")}
            <input
              value={form.topic}
              onChange={(event) => change("topic", event.target.value)}
              maxLength={100}
              required
            />
          </label>
          <label>
            {t("Difficulty", "Độ khó")}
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
            {t("Tags (comma-separated)", "Thẻ (phân tách bằng dấu phẩy)")}
            <input
              value={tagText}
              onChange={(event) => setTagText(event.target.value)}
              maxLength={300}
            placeholder={t("variables, loops", "biến, vòng lặp")}
            />
          </label>
        </div>
        <label>
          {t("Question text", "Nội dung câu hỏi")}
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
          <legend>{t("Answer options", "Các lựa chọn trả lời")}</legend>
            {form.choices.map((choice, index) => (
              <div className="question-choice-input" key={index}>
                <label>
                  {t("Option", "Lựa chọn")} {index + 1}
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
                {form.choices.length > 4 && (
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`${t("Remove option", "Xóa lựa chọn")} ${index + 1}`}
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
          <p className="muted">{t("Options: True and False", "Lựa chọn: Đúng và Sai")}</p>
        )}
        <label>
          {correctAnswerLabel}
          {form.type === "Multiple Choice" || form.type === "True / False" ? (
            <select
              value={form.correctAnswer}
              onChange={(event) => change("correctAnswer", event.target.value)}
              required
            >
              <option value="">{t("Select the correct answer", "Chọn đáp án đúng")}</option>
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
          {t("Explanation", "Giải thích")}
          <textarea
            value={form.explanation}
            onChange={(event) => change("explanation", event.target.value)}
            maxLength={2000}
            rows={3}
          />
        </label>
        <div className="question-preview">
          <span className="eyebrow">{t("PREVIEW", "XEM TRƯỚC")}</span>
          <h3>{form.question.trim() || t("Your question will appear here", "Câu hỏi của bạn sẽ hiển thị tại đây")}</h3>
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
            <p><b>{t("Accepted answer:", "Đáp án chấp nhận:")}</b> {form.correctAnswer}</p>
          )}
          {form.explanation && <p>{form.explanation}</p>}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="form-success" role="status">{notice}</p>}
        </div>
        <div className="question-editor-actions editor-modal-footer">
          <Button type="submit">{initialQuestion ? t("Save changes", "Lưu thay đổi") : t("Save question", "Lưu câu hỏi")}</Button>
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

function QuestionCard({
  question,
  onEdit,
  onArchive,
  admin = false,
}) {
  const t = useUiText();
  return (
    <Card className="admin-record question-bank-record">
      <div className="admin-record-heading">
        <span className="badge">{question.type}</span>
        <span className={`feedback-status ${question.archived ? "closed" : "resolved"}`}>
          {question.archived ? t("Archived", "Đã lưu trữ") : t("Active", "Đang hoạt động")}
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
                <b className="admin-correct-answer"> · {t("Correct", "Đúng")}</b>
              )}
            </li>
          ))}
        </ol>
      )}
      <p><b>{question.type === "Short Answer" ? t("Accepted answer:", "Đáp án được chấp nhận:") : t("Correct answer:", "Đáp án đúng:")}</b> {question.correctAnswer}</p>
      {question.explanation && <p><b>{t("Explanation:", "Giải thích:")}</b> {question.explanation}</p>}
      {question.tags?.length > 0 && (
        <div className="question-bank-tags">
          {question.tags.map((tag) => <span key={tag}>{tag}</span>)}
        </div>
      )}
      <div className="admin-feedback-meta">
        {admin && (
          <span>{t("Created by:", "Người tạo:")} {question.creator?.name || t("Unknown", "Không rõ")} · {question.creator?.email || t("No email", "Không có email")}</span>
        )}
        <span>{t("Created", "Đã tạo")} {new Date(question.createdAt).toLocaleString()}</span>
        <span>{t("Updated", "Đã cập nhật")} {new Date(question.updatedAt).toLocaleString()}</span>
      </div>
      <div className="question-bank-actions">
        <Button type="button" variant="secondary" onClick={() => onEdit(question)}>
          {t("Edit", "Chỉnh sửa")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => onArchive(question, !question.archived)}
        >
          {question.archived ? t("Restore", "Khôi phục") : t("Archive", "Lưu trữ")}
        </Button>
      </div>
    </Card>
  );
}

function BankList({ questions, isAdmin, onEdit, onArchive }) {
  const t = useUiText();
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
          {t("Search", "Tìm kiếm")}
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Question, topic, answer, or tag", "Câu hỏi, chủ đề, đáp án hoặc thẻ")}
          />
        </label>
        <label>{t("Subject", "Môn học")}
          <select value={subject} onChange={(event) => setSubject(event.target.value)}>
            <option value="All">{t("All", "Tất cả")}</option>
            {subjects.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>{t("Type", "Loại")}
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="All">{t("All", "Tất cả")}</option>
            {types.map((value) => <option key={value} value={value}>{t(value, ({ "Multiple Choice": "Trắc nghiệm", "True / False": "Đúng / Sai", "Short Answer": "Trả lời ngắn" })[value])}</option>)}
          </select>
        </label>
        <label>{t("Difficulty", "Độ khó")}
          <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
            <option value="All">{t("All", "Tất cả")}</option>
            {difficulties.map((value) => <option key={value} value={value}>{t(value, ({ Easy: "Dễ", Medium: "Trung bình", Hard: "Khó" })[value])}</option>)}
          </select>
        </label>
        <label>{t("Status", "Trạng thái")}
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="All">{t("All", "Tất cả")}</option><option value="Active">{t("Active", "Đang hoạt động")}</option><option value="Archived">{t("Archived", "Đã lưu trữ")}</option>
          </select>
        </label>
        <label>{t("Sort by", "Sắp xếp theo")}
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="updated">{t("Recently updated", "Cập nhật gần đây")}</option>
            <option value="created">{t("Recently created", "Tạo gần đây")}</option>
            <option value="title">{t("Question text", "Nội dung câu hỏi")}</option>
          </select>
        </label>
      </div>
      {filtered.length === 0 ? (
        <Card>
          <Empty title={questions.length ? t("No matching questions", "Không có câu hỏi phù hợp") : t("No questions yet", "Chưa có câu hỏi") }>
            {questions.length
              ? t("Try changing the search or filters.", "Hãy thay đổi từ khóa hoặc bộ lọc.")
              : t("Create a question to start building your reusable bank.", "Tạo câu hỏi để bắt đầu xây dựng ngân hàng câu hỏi có thể tái sử dụng.")}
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
  const t = useUiText();
  const {
    state,
    persistenceStatus,
    persistenceError,
    retryWorkspaceLoad,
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
  const save = async (value) => {
    const result = await (editing && !editing.new
      ? updateBankQuestion(editing.id, value)
      : createBankQuestion(value));
    if (result.success) {
      setEditing(null);
      setMessage(editing ? t("Question changes saved.", "Đã lưu thay đổi câu hỏi.") : t("Question created.", "Đã tạo câu hỏi."));
    }
    return result;
  };
  const archive = async (question, archived) => {
    if (
      !window.confirm(
        archived
          ? t("Archive this question? It will be excluded from default assignment selection.", "Lưu trữ câu hỏi này? Câu hỏi sẽ bị loại khỏi danh sách chọn mặc định cho bài tập.")
          : t("Restore this question to active use?", "Khôi phục câu hỏi để tiếp tục sử dụng?"),
      )
    )
      return;
    const result = await setBankQuestionArchived(question.id, archived);
    setMessage(result.error || (archived ? t("Question archived.", "Đã lưu trữ câu hỏi.") : t("Question restored.", "Đã khôi phục câu hỏi.")));
  };
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">{t("TEACHER WORKSPACE", "KHÔNG GIAN GIÁO VIÊN")}</span>
          <h1>{t("Question Bank", "Ngân hàng câu hỏi")}</h1>
          <p>{t("Create reusable questions for future classroom assignments.", "Tạo câu hỏi có thể tái sử dụng cho các bài tập trên lớp.")}</p>
        </div>
        {!editing && (
          <Button onClick={() => { setMessage(""); setEditing({ new: true }); }}>
            {t("Create question", "Tạo câu hỏi")}
          </Button>
        )}
      </div>
      {persistenceStatus !== "ready" && (
        <p className="form-error" role="status">
          {persistenceError?.message || `${t("Question Bank storage is", "Kho câu hỏi đang ở trạng thái")} ${persistenceStatus}; ${t("changes are unavailable until it is ready.", "chưa thể thay đổi cho đến khi sẵn sàng.")}`}
          {persistenceStatus === "blocked" && <Button type="button" variant="secondary" onClick={retryWorkspaceLoad}>{t("Retry", "Thử lại")}</Button>}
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
        <h2>{t("Your questions", "Câu hỏi của bạn")} ({questions.length})</h2>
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
  const t = useUiText();
  const { state, updateBankQuestion, setBankQuestionArchived } = useDemo();
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");
  const questions = Array.isArray(state.questionBank) ? state.questionBank : [];
  const save = async (value) => {
    const result = await updateBankQuestion(editing.id, value);
    if (result.success) {
      setEditing(null);
      setMessage(t("Question changes saved.", "Đã lưu thay đổi câu hỏi."));
    }
    return result;
  };
  const archive = async (question, archived) => {
    if (
      !window.confirm(
        archived
          ? t("Archive this Teacher question?", "Lưu trữ câu hỏi này của giáo viên?")
          : t("Restore this Teacher question?", "Khôi phục câu hỏi này của giáo viên?"),
      )
    )
      return;
    const result = await setBankQuestionArchived(question.id, archived);
    setMessage(result.error || (archived ? t("Question archived.", "Đã lưu trữ câu hỏi.") : t("Question restored.", "Đã khôi phục câu hỏi.")));
  };
  return (
    <section className="question-bank-admin-section">
      <div className="section-head compact">
        <div>
          <h2>{t("Teacher Question Bank", "Ngân hàng câu hỏi giáo viên")} ({questions.length})</h2>
          <p>{t("Manage reusable Teacher questions across the workspace.", "Quản lý câu hỏi dùng chung của giáo viên trong hệ thống.")}</p>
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
