import { Card } from "./UI";

export function LessonSectionNavigation({ activeSection, onChange }) {
  return (
    <nav className="lesson-section-nav" aria-label="Lesson sections">
      <button
        type="button"
        aria-pressed={activeSection === "theory"}
        className={activeSection === "theory" ? "active" : ""}
        onClick={() => onChange("theory")}
      >
        Theory
      </button>
      <button
        type="button"
        aria-pressed={activeSection === "exercises"}
        className={activeSection === "exercises" ? "active" : ""}
        onClick={() => onChange("exercises")}
      >
        Exercises
      </button>
    </nav>
  );
}

export function LessonTheory({ lesson }) {
  return (
    <div className="lesson-theory">
      <Card>
        <h2>Concept</h2>
        <p>{lesson.content}</p>
        {lesson.contentVi && <p className="lesson-theory-copy__translation" lang="vi">{lesson.contentVi}</p>}
      </Card>
      {lesson.code && (
        <Card>
          <h2>Syntax and practical example</h2>
          <pre>
            <code>{lesson.code}</code>
          </pre>
        </Card>
      )}
      {lesson.check?.explanation && (
        <Card>
          <h2>Rule to remember</h2>
          <p>{lesson.check.explanation}</p>
        </Card>
      )}
    </div>
  );
}
