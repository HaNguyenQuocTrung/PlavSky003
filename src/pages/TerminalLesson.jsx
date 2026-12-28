import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../components/UI";
import { useDemo } from "../context/DemoContext";
import {
  LessonSectionNavigation,
  LessonTheory,
} from "../components/LessonTheory";

const initialFileSystem = () => ({
  cwd: "/home/learner",
  directories: ["/", "/home", "/home/learner", "/home/learner/projects"],
  files: {
    "/home/learner/README.txt": "Welcome to your virtual workspace.",
    "/home/learner/projects/draft.txt": "A sample project draft.",
  },
});

function resolveVirtualPath(cwd, path) {
  const segments = path.startsWith("/")
    ? []
    : cwd.split("/").filter(Boolean);

  for (const segment of path.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
    } else {
      segments.push(segment);
    }
  }

  return `/${segments.join("/")}`;
}

function parentPath(path) {
  const index = path.lastIndexOf("/");
  return index === 0 ? "/" : path.slice(0, index);
}

function executeCommand(rawCommand, fileSystem) {
  const parts = rawCommand.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { fileSystem, output: "" };

  const [command, ...args] = parts;
  const requireOnePath = () => {
    if (args.length !== 1 || args[0].startsWith("-")) {
      return { error: `Usage: ${command} <path>` };
    }
    return { path: resolveVirtualPath(fileSystem.cwd, args[0]) };
  };
  const fail = (message) => ({ fileSystem, output: message, error: true });

  switch (command) {
    case "pwd":
      return args.length
        ? fail("Usage: pwd")
        : { fileSystem, output: fileSystem.cwd };
    case "ls": {
      if (args.length > 1 || args.some((arg) => arg.startsWith("-")))
        return fail("Usage: ls [path]");
      const directory = args.length
        ? resolveVirtualPath(fileSystem.cwd, args[0])
        : fileSystem.cwd;
      if (!fileSystem.directories.includes(directory))
        return fail(`No such directory: ${directory}`);
      const entries = [
        ...fileSystem.directories
          .filter((path) => path !== directory && parentPath(path) === directory)
          .map((path) => `${path.slice(path.lastIndexOf("/") + 1)}/`),
        ...Object.keys(fileSystem.files)
          .filter((path) => parentPath(path) === directory)
          .map((path) => path.slice(path.lastIndexOf("/") + 1)),
      ].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
      return { fileSystem, output: entries.join("\n") };
    }
    case "cd": {
      if (args.length > 1 || args.some((arg) => arg.startsWith("-")))
        return fail("Usage: cd [directory]");
      const directory = args.length
        ? resolveVirtualPath(fileSystem.cwd, args[0])
        : "/home/learner";
      if (!fileSystem.directories.includes(directory))
        return fail(`No such directory: ${directory}`);
      return {
        fileSystem: { ...fileSystem, cwd: directory },
        output: "",
      };
    }
    case "mkdir": {
      const result = requireOnePath();
      if (result.error) return fail(result.error);
      if (
        fileSystem.directories.includes(result.path) ||
        Object.hasOwn(fileSystem.files, result.path)
      )
        return fail(`Already exists: ${result.path}`);
      if (!fileSystem.directories.includes(parentPath(result.path)))
        return fail(`Parent directory does not exist: ${parentPath(result.path)}`);
      return {
        fileSystem: {
          ...fileSystem,
          directories: [...fileSystem.directories, result.path],
        },
        output: "",
      };
    }
    case "touch": {
      const result = requireOnePath();
      if (result.error) return fail(result.error);
      if (fileSystem.directories.includes(result.path))
        return fail(`Is a directory: ${result.path}`);
      if (!fileSystem.directories.includes(parentPath(result.path)))
        return fail(`Parent directory does not exist: ${parentPath(result.path)}`);
      return {
        fileSystem: {
          ...fileSystem,
          files: {
            ...fileSystem.files,
            [result.path]: fileSystem.files[result.path] ?? "",
          },
        },
        output: "",
      };
    }
    case "cat": {
      const result = requireOnePath();
      if (result.error) return fail(result.error);
      if (!Object.hasOwn(fileSystem.files, result.path))
        return fail(`No such file: ${result.path}`);
      return { fileSystem, output: fileSystem.files[result.path] };
    }
    case "rm": {
      const result = requireOnePath();
      if (result.error) return fail(result.error);
      if (!Object.hasOwn(fileSystem.files, result.path))
        return fail(`No such file: ${result.path}`);
      const files = { ...fileSystem.files };
      delete files[result.path];
      return { fileSystem: { ...fileSystem, files }, output: "" };
    }
    default:
      return fail(
        `Unknown command: ${command}. Try pwd, ls, cd, mkdir, touch, cat, or rm.`,
      );
  }
}

function exercisePassed(exercise, command, result) {
  if (command.trim() !== exercise.command || result.error) return false;
  switch (exercise.verify) {
    case "cwd":
      return result.fileSystem.cwd === exercise.expected;
    case "directory":
      return result.fileSystem.directories.includes(exercise.expected);
    case "file":
      return Object.hasOwn(result.fileSystem.files, exercise.expected);
    case "missing-file":
      return !Object.hasOwn(result.fileSystem.files, exercise.expected);
    default:
      return result.output === exercise.expected;
  }
}

export function TerminalLesson({ path, lesson }) {
  const { state, completeLesson } = useDemo();
  const navigate = useNavigate();
  const [fileSystem, setFileSystem] = useState(initialFileSystem);
  const [command, setCommand] = useState("");
  const [entries, setEntries] = useState([]);
  const [completedExercises, setCompletedExercises] = useState([]);
  const [feedback, setFeedback] = useState("");
  const [activeSection, setActiveSection] = useState("theory");
  const entryId = useRef(0);
  const index = path.lessons.findIndex((item) => item.id === lesson.id);
  const complete = (state.progress[path.id] || []).includes(lesson.id);
  const onComplete = async () => {
    if (!complete) {
      const result = await completeLesson(path.id, lesson.id);
      if (result?.error) return;
    }
    const nextLesson = path.lessons[index + 1];
    navigate(nextLesson
      ? `/learning-paths/${path.id}/lessons/${nextLesson.id}`
      : "/learning-paths");
  };

  const runCommand = (event) => {
    event.preventDefault();
    const entered = command;
    const result = executeCommand(entered, fileSystem);
    const entry = {
      id: entryId.current++,
      prompt: `learner:${fileSystem.cwd}$ ${entered}`,
      output: result.output,
      error: result.error,
    };
    setFileSystem(result.fileSystem);
    setEntries((current) => [...current.slice(-49), entry]);
    setCommand("");
    const matched = lesson.terminalExercises.find(
      (exercise) =>
        !completedExercises.includes(exercise.id) &&
        exercisePassed(exercise, entered, result),
    );
    if (matched) {
      setCompletedExercises((current) => [...current, matched.id]);
      setFeedback(matched.success);
    } else if (result.error) {
      setFeedback("That command could not be completed. Check the message above.");
    } else {
      setFeedback("");
    }
  };

  const resetTerminal = () => {
    setFileSystem(initialFileSystem());
    setEntries([]);
    setCompletedExercises([]);
    setFeedback("");
    setCommand("");
  };

  return (
    <>
      <Link className="back-link" to={`/learning-paths/${path.id}`}>
        ← {path.title}
      </Link>
      <article className="lesson-page terminal-lesson-page">
        <span className="eyebrow">
          LESSON {index + 1} OF {path.lessons.length}
        </span>
        <h1>{lesson.title}</h1>
        <LessonSectionNavigation
          activeSection={activeSection}
          onChange={setActiveSection}
        />
        {activeSection === "theory" ? (
          <LessonTheory lesson={lesson} />
        ) : (
          <>
            <section
              className="terminal-exercises"
              aria-label="Terminal exercises"
            >
              <h2>Practice goals</h2>
              {lesson.terminalExercises.map((exercise) => {
                const done = completedExercises.includes(exercise.id);
                return (
                  <div
                    className={`terminal-exercise${done ? " completed" : ""}`}
                    key={exercise.id}
                  >
                    <span aria-hidden="true">{done ? "✓" : "○"}</span>
                    <div>
                      <p>{exercise.prompt}</p>
                      <small>
                        Expected outcome: <code>{exercise.expected}</code>
                      </small>
                    </div>
                  </div>
                );
              })}
            </section>
            <section className="terminal-panel" aria-label="Simulated terminal">
              <div className="terminal-panel-header">
                <span>Practice terminal · virtual workspace only</span>
                <Button variant="ghost" onClick={resetTerminal}>
                  Reset terminal
                </Button>
              </div>
              <div className="terminal-output" aria-live="polite">
                {!entries.length && (
                  <p className="terminal-welcome">
                    Try a command from this lesson. Commands affect only this
                    simulated workspace.
                  </p>
                )}
                {entries.map((entry) => (
                  <div className="terminal-entry" key={entry.id}>
                    <code className="terminal-prompt">{entry.prompt}</code>
                    {entry.output && (
                      <pre className={entry.error ? "terminal-error" : ""}>
                        {entry.output}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
              <form className="terminal-command-form" onSubmit={runCommand}>
                <label htmlFor="terminal-command">Command</label>
                <div>
                  <span aria-hidden="true">$</span>
                  <input
                    autoComplete="off"
                    id="terminal-command"
                    onChange={(event) => setCommand(event.target.value)}
                    placeholder="Type a command"
                    spellCheck="false"
                    value={command}
                  />
                  <Button disabled={!command.trim()} type="submit">
                    Run
                  </Button>
                </div>
              </form>
            </section>
            <p className="terminal-feedback" aria-live="polite">
              {feedback ||
                `${completedExercises.length} of ${lesson.terminalExercises.length} practice goals complete.`}
            </p>
          </>
        )}
        <div className="lesson-actions">
          <Button
            variant="secondary"
            disabled={!index}
            onClick={() =>
              navigate(
                `/learning-paths/${path.id}/lessons/${path.lessons[index - 1].id}`,
              )
            }
          >
            ← Previous
          </Button>
          <div>
            {!complete ? (
              <Button onClick={onComplete}>Mark complete ✓</Button>
            ) : (
              <span className="completed-note">✓ Lesson completed</span>
            )}
          </div>
          <Button
            variant="secondary"
            disabled={index === path.lessons.length - 1}
            onClick={() =>
              navigate(
                `/learning-paths/${path.id}/lessons/${path.lessons[index + 1].id}`,
              )
            }
          >
            Next →
          </Button>
        </div>
      </article>
    </>
  );
}
