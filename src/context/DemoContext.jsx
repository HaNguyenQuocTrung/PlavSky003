import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { paths } from "../data/learningData";
import {
  readStudentData,
  writeStudentData,
} from "../services/studentRepository";
const DemoContext = createContext();
const blank = {
  profile: { name: "Alex Morgan", email: "alex@plavsky.demo" },
  studentSequence: 0,
  authenticated: true,
  progress: {},
  xp: 0,
  history: [],
  quizResults: {},
  preferences: { compact: false, reminders: true },
  parentStudentConnections: [],
  classrooms: [],
  teacherRegistrationCodes: [],
  feedback: [],
  questionBank: [],
  assignments: [],
  assignmentSubmissions: [],
  parentGoals: [],
  adminActivity: [],
};

const accountRoles = ["Student", "Teacher", "Parent", "Admin"];
const getParentStudentConnections = (state) =>
  Array.isArray(state.parentStudentConnections)
    ? state.parentStudentConnections
    : [];
const getClassrooms = (state) =>
  Array.isArray(state.classrooms) ? state.classrooms : [];
const getTeacherRegistrationCodes = (state) =>
  Array.isArray(state.teacherRegistrationCodes)
    ? state.teacherRegistrationCodes
    : [];
const getQuestionBank = (state) =>
  Array.isArray(state.questionBank) ? state.questionBank : [];
const getAssignments = (state) =>
  Array.isArray(state.assignments) ? state.assignments : [];
const getAssignmentSubmissions = (state) =>
  Array.isArray(state.assignmentSubmissions) ? state.assignmentSubmissions : [];
const getParentGoals = (state) =>
  Array.isArray(state.parentGoals) ? state.parentGoals : [];
const getAccountRegistry = (state) => getStoredAccounts(state);
const isAuthenticatedAdmin = (state) =>
  state.authenticated === true && state.profile.role === "Admin";
const parentConnectionTransitions = {
  pending: ["approved", "rejected", "disconnected"],
  approved: ["disconnected"],
  rejected: ["pending"],
  disconnected: ["pending"],
};
const appendAdminActivity = (current, actor, activity) => ({
  ...current,
  adminActivity: [
    {
      id:
        globalThis.crypto?.randomUUID?.() ||
        `admin-action-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      ...activity,
      actorEmail: actor.email,
      actorName: actor.name || actor.email,
      timestamp: new Date().toISOString(),
    },
    ...(Array.isArray(current.adminActivity) ? current.adminActivity : []),
  ].slice(0, 500),
});

function registrationCodeStatus(code, now = Date.now()) {
  if (code.status === "revoked") return "Revoked";
  if (new Date(`${code.expiresOn}T23:59:59`).getTime() < now)
    return "Expired";
  if (code.usageCount >= code.maxUses) return "Exhausted";
  return "Active";
}

function makeRegistrationCode(existingCodes) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const bytes = new Uint8Array(12);
    if (globalThis.crypto?.getRandomValues) {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      for (let index = 0; index < bytes.length; index += 1)
        bytes[index] = Math.floor(Math.random() * 256);
    }
    const value = Array.from(bytes, (byte) => alphabet[byte % alphabet.length])
      .join("")
      .match(/.{1,4}/g)
      .join("-");
    const code = `PPTE-${value}`;
    if (!existingCodes.some((item) => item.code === code)) return code;
  }
  return null;
}

export function snapshotAccount(state) {
  const profile = { ...state.profile };
  const role = profile.role || "Student";
  profile.role = role;
  return {
    email: profile.email.trim().toLowerCase(),
    role,
    profile,
    status: state.accountStatus === "suspended" ? "suspended" : "active",
    registeredAt: state.registeredAt || null,
    progress: state.progress,
    xp: state.xp,
    history: state.history,
    quizResults: state.quizResults,
    preferences: state.preferences,
  };
}

export function getStoredAccounts(state) {
  const accounts = Array.isArray(state.accounts)
    ? state.accounts.filter(
        (account) =>
          account &&
          typeof account.email === "string" &&
          account.email.trim() &&
          account.profile &&
          typeof account.profile === "object" &&
          !Array.isArray(account.profile) &&
          account.profile.email?.trim().toLowerCase() ===
            account.email.trim().toLowerCase() &&
          account.role === account.profile.role &&
          accountRoles.includes(account.role),
      )
    : [];
  if (state.authenticated === false) return accounts;
  const current = snapshotAccount(state);
  if (!current.email || !accountRoles.includes(current.role)) return accounts;
  const currentIndex = accounts.findIndex(
    (account) => account.email === current.email,
  );
  if (currentIndex < 0) return [...accounts, current];
  return accounts.map((account, index) =>
    index === currentIndex
      ? {
          ...current,
          status: account.status === "suspended" ? "suspended" : current.status,
          registeredAt: account.registeredAt || current.registeredAt,
        }
      : account,
  );
}

export function saveAccountSnapshot(accounts, snapshot) {
  const next = accounts.filter((account) => account.email !== snapshot.email);
  return [...next, snapshot];
}

function getStudentSequence(state) {
  const savedSequence = Number.isSafeInteger(state.studentSequence)
    ? state.studentSequence
    : 0;
  const match = /^PPSE\d{2}(\d{4})$/.exec(state.profile.studentId || "");
  return Math.max(savedSequence, match ? Number(match[1]) : 0);
}

function createStudentId(enrollmentYear, sequence) {
  if (sequence > 9999) return null;
  return `PPSE${String(enrollmentYear).slice(-2)}${String(sequence).padStart(4, "0")}`;
}

const questionTypes = ["Multiple Choice", "True / False", "Short Answer"];
const questionDifficulties = ["Easy", "Medium", "Hard"];
function validateQuestion(question) {
  if (!question || typeof question !== "object")
    return { error: "Enter valid question details." };
  const choices =
    question.type === "True / False"
      ? ["True", "False"]
      : Array.isArray(question.choices)
        ? question.choices.map((choice) => String(choice).trim()).filter(Boolean)
        : [];
  const correctAnswer =
    typeof question.correctAnswer === "string"
      ? question.correctAnswer.trim()
      : "";
  if (!questionTypes.includes(question.type))
    return { error: "Choose a supported question type." };
  if (typeof question.question !== "string" || !question.question.trim())
    return { error: "Enter the question text." };
  if (typeof question.topic !== "string" || !question.topic.trim())
    return { error: "Enter a topic." };
  if (typeof question.subject !== "string" || !question.subject.trim())
    return { error: "Enter a subject or programming language." };
  if (!questionDifficulties.includes(question.difficulty))
    return { error: "Choose Easy, Medium, or Hard difficulty." };
  if (question.type === "Multiple Choice") {
    if (choices.length < 2)
      return { error: "Multiple choice questions need at least two options." };
    if (new Set(choices.map((choice) => choice.toLowerCase())).size !== choices.length)
      return { error: "Multiple choice options must be unique." };
    if (!choices.includes(correctAnswer))
      return { error: "Select a correct answer from the options." };
  } else if (question.type === "True / False") {
    if (!["True", "False"].includes(correctAnswer))
      return { error: "Choose True or False as the correct answer." };
  } else if (!correctAnswer) {
    return { error: "Enter an accepted short answer." };
  }
  const tags = Array.isArray(question.tags)
    ? question.tags.map((tag) => String(tag).trim()).filter(Boolean)
    : [];
  return {
    value: {
      type: question.type,
      question: question.question.trim(),
      choices: question.type === "Short Answer" ? [] : choices,
      correctAnswer,
      explanation: String(question.explanation || "").trim(),
      subject: question.subject.trim(),
      level: String(question.level || "").trim(),
      topic: question.topic.trim(),
      difficulty: question.difficulty,
      tags: [...new Set(tags)],
    },
  };
}

function createQuestionId() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `question-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

function isStudentAssignmentMember(state, assignment, studentEmail) {
  const classroom = getClassrooms(state).find(
    (item) =>
      item.id === assignment.classId &&
      item.teacherEmail === assignment.teacherEmail,
  );
  return Boolean(classroom?.members?.includes(studentEmail));
}

function snapshotAssignmentQuestion(question, points) {
  return {
    questionId: question.id,
    type: question.type,
    question: question.question,
    choices: [...(question.choices || [])],
    correctAnswer: question.correctAnswer,
    explanation: question.explanation || "",
    subject: question.subject,
    level: question.level || "",
    topic: question.topic,
    difficulty: question.difficulty,
    tags: [...(question.tags || [])],
    points,
  };
}

function calculateAssignmentScore(questions, answers, grades = {}) {
  let score = 0;
  for (const question of questions) {
    if (question.type === "Short Answer") {
      const grade = grades[question.questionId];
      if (grade && Number.isFinite(grade.score)) score += grade.score;
      continue;
    }
    const answer = answers[question.questionId];
    if (
      typeof answer === "string" &&
      answer.trim().toLowerCase() ===
        String(question.correctAnswer).trim().toLowerCase()
    )
      score += question.points;
  }
  return score;
}

function studentSubmissionView(submission) {
  if (!submission) return null;
  const { questionSnapshots, ...safeSubmission } = submission;
  return {
    ...safeSubmission,
    questions: (questionSnapshots || []).map(
      ({ correctAnswer, explanation, ...question }) => question,
    ),
  };
}

function isApprovedParentConnection(state, parentEmail, studentEmail) {
  return getParentStudentConnections(state).some(
    (connection) =>
      connection.parentEmail === parentEmail &&
      connection.studentEmail === studentEmail &&
      connection.status === "approved",
  );
}

export function DemoProvider({ children }) {
  const [state, setStateValue] = useState(blank);
  const [persistenceStatus, setPersistenceStatus] = useState("initializing");
  const [persistenceError, setPersistenceError] = useState(null);
  const persistenceStatusRef = useRef("initializing");
  const initializationStarted = useRef(false);
  const pendingUpdates = useRef([]);
  const skipInitialWrite = useRef(true);
  const setState = useCallback((update) => {
    if (persistenceStatusRef.current === "initializing") {
      pendingUpdates.current.push(update);
    } else if (
      persistenceStatusRef.current === "ready" &&
      skipInitialWrite.current
    ) {
      skipInitialWrite.current = false;
    }
    setStateValue(update);
  }, []);

  useEffect(() => {
    if (initializationStarted.current) return;
    initializationStarted.current = true;
    const result = readStudentData(blank);
    if (result.status === "error") {
      persistenceStatusRef.current = "blocked";
      setPersistenceError(result.error);
      setPersistenceStatus("blocked");
      return;
    }

    const updates = pendingUpdates.current.splice(0);
    if (updates.length > 0) skipInitialWrite.current = false;
    persistenceStatusRef.current = "ready";
    setStateValue((loadedState) =>
      updates.reduce(
        (current, update) =>
          typeof update === "function" ? update(current) : update,
        result.data,
      ),
    );
    setPersistenceStatus("ready");
  }, []);

  useEffect(() => {
    if (persistenceStatus !== "ready") return;
    if (skipInitialWrite.current) {
      skipInitialWrite.current = false;
      return;
    }

    const result = writeStudentData(state);
    if (result.status === "error") {
      persistenceStatusRef.current = "blocked";
      setPersistenceError(result.error);
      setPersistenceStatus("blocked");
    }
  }, [persistenceStatus, state]);

  useEffect(() => {
    if (persistenceStatus !== "ready") return;
    if (state.authenticated === false) return;
    const accounts = getStoredAccounts(state);
    if (JSON.stringify(state.accounts || []) !== JSON.stringify(accounts)) {
      setStateValue((current) => ({
        ...current,
        accounts: getStoredAccounts(current),
      }));
    }
  }, [persistenceStatus, state]);

  useEffect(() => {
    if (persistenceStatus !== "ready") return;
    if (state.authenticated === false) return;
    const role = state.profile.role || "Student";
    if (role !== "Student") return;

    const sequence = getStudentSequence(state);
    if (state.profile.studentId && state.studentSequence >= sequence) return;

    const enrollmentYear =
      state.profile.enrollmentYear || String(new Date().getFullYear());
    setState((current) => {
      if ((current.profile.role || "Student") !== "Student") return current;
      const currentSequence = getStudentSequence(current);
      if (current.profile.studentId && current.studentSequence >= currentSequence)
        return current;
      const studentId =
        current.profile.studentId ||
        createStudentId(enrollmentYear, currentSequence + 1);
      if (!studentId) return current;
      const match = /^PPSE\d{2}(\d{4})$/.exec(studentId);
      return {
        ...current,
        studentSequence: Math.max(
          currentSequence,
          match ? Number(match[1]) : 0,
        ),
        profile: {
          ...current.profile,
          role: "Student",
          enrollmentYear,
          studentId,
        },
      };
    });
  }, [persistenceStatus, state, setState]);

  const addActivity = (label, detail = "") => {
    const activity = {
      id: Date.now(),
      label,
      detail,
      date: new Date().toISOString(),
    };
    setState((s) => ({
      ...s,
      history: [activity, ...s.history].slice(0, 30),
    }));
  };
  const updateCurrentProfile = (changes) => {
    if (state.authenticated !== true || !changes || typeof changes !== "object")
      return { error: "An authenticated account is required to update a profile." };
    const name = typeof changes.name === "string" ? changes.name.trim() : "";
    if (!name) return { error: "Enter a display name." };
    if (
      changes.email &&
      changes.email.trim().toLowerCase() !==
        state.profile.email.trim().toLowerCase()
    )
      return { error: "Account email is an identity field and cannot be changed here." };
    if (changes.role && changes.role !== state.profile.role)
      return { error: "An account's role cannot be changed." };
    if (
      changes.studentId &&
      changes.studentId !== state.profile.studentId
    )
      return { error: "A Student ID cannot be changed." };
    setState((current) => {
      if (
        current.authenticated !== true ||
        current.profile.email.trim().toLowerCase() !==
          state.profile.email.trim().toLowerCase()
      )
        return current;
      return {
        ...current,
        profile: { ...current.profile, name },
      };
    });
    return { success: true };
  };
  const completeLesson = (pathId, lessonId) => {
    const activity = {
      id: Date.now(),
      label: "Lesson completed",
      detail:
        paths
          .find((p) => p.id === pathId)
          ?.lessons.find((l) => l.id === lessonId)?.title || "",
      date: new Date().toISOString(),
    };
    setState((s) => {
      const done = s.progress[pathId] || [];
      if (done.includes(lessonId)) return s;
      return {
        ...s,
        progress: { ...s.progress, [pathId]: [...done, lessonId] },
        xp: s.xp + 25,
        history: [activity, ...s.history],
      };
    });
  };
  const resetPath = (pathId) => {
    const activity = {
      id: Date.now(),
      label: "Path progress reset",
      detail: paths.find((p) => p.id === pathId)?.title || "",
      date: new Date().toISOString(),
    };
    setState((s) => {
      const progress = { ...s.progress };
      delete progress[pathId];
      return {
        ...s,
        progress,
        history: [activity, ...s.history],
      };
    });
  };
  const saveQuiz = (quizId, score, total) => {
    const date = new Date().toISOString();
    const historyActivity = {
      id: Date.now(),
      label: "Quiz completed",
      detail: `Scored ${score}/${total}`,
      topic: paths.find((path) => `${path.id}-quiz` === quizId)?.title,
      date: new Date().toISOString(),
    };
    setState((s) => {
      if (s.quizResults[quizId])
        return {
          ...s,
          quizResults: {
            ...s.quizResults,
            [quizId]: { score, total, date },
          },
        };
      return {
        ...s,
        quizResults: {
          ...s.quizResults,
          [quizId]: { score, total, date },
        },
        xp: s.xp + Math.round((score / total) * 40),
        history: [historyActivity, ...s.history],
      };
    });
  };
  const deleteActivities = (activities) => {
    const selectedActivities = new Set(activities);
    setState((s) => ({
      ...s,
      history: s.history.filter(
        (activity) => !selectedActivities.has(activity),
      ),
    }));
  };
  const requestParentConnection = (studentId) => {
    if ((state.profile.role || "Student") !== "Parent")
      return { error: "Only Parent accounts can submit connection requests." };
    const normalizedId = studentId.trim().toUpperCase();
    if (!/^PPSE\d{6}$/.test(normalizedId))
      return { error: "Enter a valid Student ID in PPSEYYNNNN format." };

    const student = getStoredAccounts(state).find(
      (account) =>
        account.role === "Student" &&
        account.profile.studentId?.toUpperCase() === normalizedId,
    );
    if (!student)
      return { error: "No Student account was found for that Student ID." };

    const parentEmail = state.profile.email.trim().toLowerCase();
    const studentEmail = student.email;
    const connections = getParentStudentConnections(state);
    if (
      connections.some(
        (connection) =>
          connection.studentEmail === studentEmail &&
          connection.status === "approved" &&
          connection.parentEmail !== parentEmail,
      )
    )
      return {
        error: "This Student is already connected to another Parent.",
      };

    const existing = connections.find(
      (connection) =>
        connection.parentEmail === parentEmail &&
        connection.studentEmail === studentEmail,
    );
    if (existing?.status === "pending")
      return { error: "A request to this Student is already pending." };
    if (existing?.status === "approved")
      return { error: "You are already connected to this Student." };

    const requestedAt = new Date().toISOString();
    const request = {
      id: `${parentEmail}:${studentEmail}`,
      parentEmail,
      studentEmail,
      studentId: student.profile.studentId,
      studentFirstName: student.profile.name?.trim().split(/\s+/)[0] || "Student",
      status: "pending",
      requestedAt,
      statusHistory: [
        ...(Array.isArray(existing?.statusHistory) ? existing.statusHistory : []),
        {
          fromStatus: existing?.status || null,
          status: "pending",
          changedAt: requestedAt,
          changedBy: parentEmail,
        },
      ],
    };
    setState((current) => ({
      ...current,
      parentStudentConnections: [
        ...getParentStudentConnections(current).filter(
          (connection) => connection.id !== request.id,
        ),
        request,
      ],
    }));
    return { success: true };
  };
  const respondToParentConnection = (requestId, status) => {
    if (
      (state.profile.role || "Student") !== "Student" ||
      !["approved", "rejected"].includes(status)
    )
      return { error: "This connection response is not available." };
    const studentEmail = state.profile.email.trim().toLowerCase();
    const request = getParentStudentConnections(state).find(
      (connection) =>
        connection.id === requestId &&
        connection.studentEmail === studentEmail &&
        connection.status === "pending",
    );
    if (!request) return { error: "This request is no longer pending." };
    if (
      status === "approved" &&
      getParentStudentConnections(state).some(
        (connection) =>
          connection.studentEmail === studentEmail &&
          connection.status === "approved" &&
          connection.parentEmail !== request.parentEmail,
      )
    )
      return { error: "You are already connected to another Parent." };

    const changedAt = new Date().toISOString();
    setState((current) => {
      const currentConnections = getParentStudentConnections(current);
      if (
        !currentConnections.some(
          (connection) =>
            connection.id === requestId &&
            connection.studentEmail === studentEmail &&
            connection.status === "pending",
        ) ||
        (status === "approved" &&
          currentConnections.some(
            (connection) =>
              connection.studentEmail === studentEmail &&
              connection.status === "approved" &&
              connection.parentEmail !== request.parentEmail,
          ))
      )
        return current;
      return {
        ...current,
        parentStudentConnections: currentConnections.map((connection) => {
          if (
            connection.id === requestId &&
            connection.studentEmail === studentEmail &&
            connection.status === "pending"
          )
            return {
              ...connection,
              status,
              statusHistory: [
                ...(Array.isArray(connection.statusHistory)
                  ? connection.statusHistory
                  : []),
                {
                  fromStatus: "pending",
                  status,
                  changedAt,
                  changedBy: studentEmail,
                },
              ],
            };
          if (
            status === "approved" &&
            connection.studentEmail === studentEmail &&
            connection.parentEmail !== request.parentEmail &&
            connection.status === "pending"
          )
            return {
              ...connection,
              status: "rejected",
              statusHistory: [
                ...(Array.isArray(connection.statusHistory)
                  ? connection.statusHistory
                  : []),
                {
                  fromStatus: "pending",
                  status: "rejected",
                  changedAt,
                  changedBy: studentEmail,
                },
              ],
            };
          return connection;
        },
        ),
      };
    });
    return { success: true };
  };
  const removeParentConnection = (connectionId) => {
    const connection = getParentStudentConnections(state).find(
      (item) => item.id === connectionId,
    );
    const email = state.profile.email.trim().toLowerCase();
    if (
      !connection ||
      ![connection.parentEmail, connection.studentEmail].includes(email)
    )
      return { error: "This connection is not available to remove." };

    const disconnectedAt = new Date().toISOString();
    setState((current) => ({
      ...current,
      parentStudentConnections: getParentStudentConnections(current).map(
        (item) =>
          item.id === connectionId
            ? {
                ...item,
                status: "disconnected",
                statusHistory: [
                  ...(Array.isArray(item.statusHistory)
                    ? item.statusHistory
                    : []),
                  {
                    fromStatus: item.status,
                    status: "disconnected",
                    changedAt: disconnectedAt,
                    changedBy: email,
                  },
                ],
              }
            : item,
      ),
    }));
    return { success: true };
  };
  const createClassroom = ({ name, subject, gradeLevel, description }) => {
    if ((state.profile.role || "Student") !== "Teacher")
      return { error: "Only Teachers can create classes." };
    const details = {
      name: name.trim(),
      subject: subject.trim(),
      gradeLevel: gradeLevel.trim(),
      description: description.trim(),
    };
    if (
      !details.name ||
      !details.subject ||
      !details.gradeLevel ||
      !details.description
    )
      return { error: "Complete every class field before saving." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const classroom = {
      id: `${teacherEmail}:${Date.now()}`,
      teacherEmail,
      ...details,
      status: "active",
      createdAt: new Date().toISOString(),
      members: [],
      joinRequests: [],
      invitations: [],
    };
    setState((current) => ({
      ...current,
      classrooms: [...getClassrooms(current), classroom],
    }));
    return { success: true };
  };
  const updateClassroom = (classId, { name, subject, gradeLevel, description }) => {
    if ((state.profile.role || "Student") !== "Teacher")
      return { error: "Only Teachers can edit classes." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const classroom = getClassrooms(state).find(
      (item) => item.id === classId && item.teacherEmail === teacherEmail,
    );
    if (!classroom) return { error: "This class is not available to edit." };
    const details = {
      name: name.trim(),
      subject: subject.trim(),
      gradeLevel: gradeLevel.trim(),
      description: description.trim(),
    };
    if (
      !details.name ||
      !details.subject ||
      !details.gradeLevel ||
      !details.description
    )
      return { error: "Complete every class field before saving." };
    setState((current) => ({
      ...current,
      classrooms: getClassrooms(current).map((item) =>
        item.id === classId && item.teacherEmail === teacherEmail
          ? { ...item, ...details }
          : item,
      ),
    }));
    return { success: true };
  };
  const archiveClassroom = (classId) => {
    if ((state.profile.role || "Student") !== "Teacher")
      return { error: "Only Teachers can archive classes." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    if (
      !getClassrooms(state).some(
        (item) =>
          item.id === classId &&
          item.teacherEmail === teacherEmail &&
          item.status === "active",
      )
    )
      return { error: "This active class is not available to archive." };
    setState((current) => ({
      ...current,
      classrooms: getClassrooms(current).map((item) =>
        item.id === classId && item.teacherEmail === teacherEmail
          ? { ...item, status: "archived" }
          : item,
      ),
    }));
    return { success: true };
  };
  const setAdminAccountStatus = (email, status) => {
    if (!isAuthenticatedAdmin(state))
      return { error: "Only an authenticated Admin can manage accounts." };
    if (!["active", "suspended"].includes(status))
      return { error: "Choose a valid account status." };
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const accounts = getAccountRegistry(state);
    const target = accounts.find((item) => item.email === normalizedEmail);
    if (!target) return { error: "This account is unavailable." };
    const actorEmail = state.profile.email.trim().toLowerCase();
    if (target.email === actorEmail)
      return { error: "You cannot change the status of your current Admin account." };
    if (
      status === "suspended" &&
      target.role === "Admin" &&
      target.status !== "suspended" &&
      accounts.filter(
        (account) => account.role === "Admin" && account.status !== "suspended",
      ).length <= 1
    )
      return { error: "The last active Admin account cannot be suspended." };
    if ((target.status || "active") === status)
      return { error: `This account is already ${status}.` };
    const actor = {
      email: actorEmail,
      name: state.profile.name,
    };
    setState((current) =>
      appendAdminActivity(
        {
          ...current,
          accounts: getAccountRegistry(current).map((account) =>
            account.email === normalizedEmail
              ? { ...account, status }
              : account,
          ),
        },
        actor,
        {
          action: status === "suspended" ? "account_suspended" : "account_reactivated",
          recordType: "account",
          recordId: normalizedEmail,
          summary: `${status === "suspended" ? "Suspended" : "Reactivated"} ${normalizedEmail}`,
        },
      ),
    );
    return { success: true };
  };
  const setAdminClassroomStatus = (classId, status) => {
    if (!isAuthenticatedAdmin(state))
      return { error: "Only an authenticated Admin can manage classrooms." };
    if (!["active", "archived"].includes(status))
      return { error: "Choose a valid classroom status." };
    const classroom = getClassrooms(state).find((item) => item.id === classId);
    if (!classroom) return { error: "This classroom is unavailable." };
    if (classroom.status === status)
      return { error: `This classroom is already ${status}.` };
    const actor = {
      email: state.profile.email.trim().toLowerCase(),
      name: state.profile.name,
    };
    setState((current) =>
      appendAdminActivity(
        {
          ...current,
          classrooms: getClassrooms(current).map((item) =>
            item.id === classId
              ? {
                  ...item,
                  status,
                  adminStatusUpdatedAt: new Date().toISOString(),
                }
              : item,
          ),
        },
        actor,
        {
          action: status === "archived" ? "classroom_archived" : "classroom_restored",
          recordType: "classroom",
          recordId: classId,
          summary: `${status === "archived" ? "Archived" : "Restored"} classroom ${classroom.name}`,
        },
      ),
    );
    return { success: true };
  };
  const setAdminConnectionStatus = (connectionId, status) => {
    if (!isAuthenticatedAdmin(state))
      return { error: "Only an authenticated Admin can manage relationships." };
    if (!["pending", "approved", "rejected", "disconnected"].includes(status))
      return { error: "Choose a valid relationship status." };
    const connection = getParentStudentConnections(state).find(
      (item) => item.id === connectionId,
    );
    if (!connection) return { error: "This relationship is unavailable." };
    if (connection.status === status)
      return { error: `This relationship is already ${status}.` };
    if (!parentConnectionTransitions[connection.status]?.includes(status))
      return {
        error: `A ${connection.status} relationship cannot transition directly to ${status}.`,
      };
    if (
      status === "approved" &&
      getParentStudentConnections(state).some(
        (item) =>
          item.studentEmail === connection.studentEmail &&
          item.parentEmail !== connection.parentEmail &&
          item.status === "approved",
      )
    )
      return { error: "This Student already has another approved Parent connection." };
    const actor = {
      email: state.profile.email.trim().toLowerCase(),
      name: state.profile.name,
    };
    setState((current) => {
      const currentConnections = getParentStudentConnections(current);
      const currentConnection = currentConnections.find(
        (item) => item.id === connectionId,
      );
      if (
        !currentConnection ||
        !parentConnectionTransitions[currentConnection.status]?.includes(status) ||
        (status === "approved" &&
          currentConnections.some(
            (item) =>
              item.studentEmail === currentConnection.studentEmail &&
              item.parentEmail !== currentConnection.parentEmail &&
              item.status === "approved",
          ))
      )
        return current;
      const changedAt = new Date().toISOString();
      const fromStatus = currentConnection.status;
      return appendAdminActivity(
        {
          ...current,
          parentStudentConnections: currentConnections.map((item) =>
            item.id === connectionId
              ? {
                  ...item,
                  status,
                  statusHistory: [
                    ...(Array.isArray(item.statusHistory)
                      ? item.statusHistory
                      : []),
                    {
                      fromStatus,
                      status,
                      changedAt,
                      changedBy: actor.email,
                    },
                  ],
                }
              : item,
          ),
        },
        actor,
        {
          action: "relationship_status_changed",
          recordType: "parent_student_connection",
          recordId: connectionId,
          summary: `Changed relationship ${currentConnection.parentEmail} → ${currentConnection.studentEmail} from ${fromStatus} to ${status}`,
        },
      );
    });
    return { success: true };
  };
  const inviteStudentToClass = (classId, studentId) => {
    if ((state.profile.role || "Student") !== "Teacher")
      return { error: "Only Teachers can invite Students." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const classroom = getClassrooms(state).find(
      (item) =>
        item.id === classId &&
        item.teacherEmail === teacherEmail &&
        item.status === "active",
    );
    if (!classroom) return { error: "This active class is not available." };
    const normalizedId = studentId.trim().toUpperCase();
    if (!/^PPSE\d{6}$/.test(normalizedId))
      return { error: "Enter a valid Student ID in PPSEYYNNNN format." };
    const student = getStoredAccounts(state).find(
      (account) =>
        account.role === "Student" &&
        account.profile.studentId?.toUpperCase() === normalizedId,
    );
    if (!student)
      return { error: "No Student account was found for that Student ID." };
    const studentEmail = student.email;
    if (classroom.members.includes(studentEmail))
      return { error: "This Student is already enrolled in the class." };
    if (
      classroom.invitations.some(
        (invite) =>
          invite.studentEmail === studentEmail && invite.status === "pending",
      )
    )
      return { error: "An invitation to this Student is already pending." };
    if (
      classroom.joinRequests.some(
        (request) =>
          request.studentEmail === studentEmail && request.status === "pending",
      )
    )
      return {
        error: "This Student already has a pending request to join the class.",
      };
    const invitation = {
      id: `${classId}:${studentEmail}`,
      studentEmail,
      studentId: student.profile.studentId,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    setState((current) => ({
      ...current,
      classrooms: getClassrooms(current).map((item) =>
        item.id === classId && item.teacherEmail === teacherEmail
          ? {
              ...item,
              invitations: [
                ...item.invitations.filter(
                  (invite) => invite.studentEmail !== studentEmail,
                ),
                invitation,
              ],
            }
          : item,
      ),
    }));
    return { success: true };
  };
  const requestClassroomMembership = (classId) => {
    if ((state.profile.role || "Student") !== "Student")
      return { error: "Only Students can request to join classes." };
    const studentEmail = state.profile.email.trim().toLowerCase();
    const classroom = getClassrooms(state).find(
      (item) => item.id === classId && item.status === "active",
    );
    if (!classroom) return { error: "This active class is not available." };
    if (classroom.members.includes(studentEmail))
      return { error: "You are already enrolled in this class." };
    if (
      classroom.invitations.some(
        (invite) =>
          invite.studentEmail === studentEmail && invite.status === "pending",
      )
    )
      return {
        error: "You have a pending invitation. Respond to it instead.",
      };
    const existing = classroom.joinRequests.find(
      (request) => request.studentEmail === studentEmail,
    );
    if (existing?.status === "pending")
      return { error: "Your request to join this class is already pending." };
    const request = {
      id: `${classId}:${studentEmail}`,
      studentEmail,
      studentId: state.profile.studentId,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    setState((current) => ({
      ...current,
      classrooms: getClassrooms(current).map((item) =>
        item.id === classId && item.status === "active"
          ? {
              ...item,
              joinRequests: [
                ...item.joinRequests.filter(
                  (entry) => entry.studentEmail !== studentEmail,
                ),
                request,
              ],
            }
          : item,
      ),
    }));
    return { success: true };
  };
  const respondToClassJoinRequest = (classId, requestId, status) => {
    if (
      (state.profile.role || "Student") !== "Teacher" ||
      !["approved", "rejected"].includes(status)
    )
      return { error: "This join request response is not available." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const classroom = getClassrooms(state).find(
      (item) =>
        item.id === classId &&
        item.teacherEmail === teacherEmail &&
        item.status === "active",
    );
    const request = classroom?.joinRequests.find(
      (entry) => entry.id === requestId && entry.status === "pending",
    );
    if (!request) return { error: "This join request is no longer pending." };
    setState((current) => ({
      ...current,
      classrooms: getClassrooms(current).map((item) => {
        if (item.id !== classId || item.teacherEmail !== teacherEmail)
          return item;
        const alreadyMember = item.members.includes(request.studentEmail);
        const finalStatus = status === "approved" && !alreadyMember
          ? "approved"
          : status === "approved"
            ? "rejected"
            : status;
        return {
          ...item,
          members:
            finalStatus === "approved" && !alreadyMember
              ? [...item.members, request.studentEmail]
              : item.members,
          joinRequests: item.joinRequests.map((entry) =>
            entry.id === requestId
              ? { ...entry, status: finalStatus }
              : entry,
          ),
          invitations: item.invitations.map((invite) =>
            status === "approved" &&
            invite.studentEmail === request.studentEmail &&
            invite.status === "pending"
              ? { ...invite, status: "declined" }
              : invite,
          ),
        };
      }),
    }));
    return { success: true };
  };
  const respondToClassInvitation = (classId, invitationId, accept) => {
    if ((state.profile.role || "Student") !== "Student")
      return { error: "Only Students can respond to class invitations." };
    const studentEmail = state.profile.email.trim().toLowerCase();
    const classroom = getClassrooms(state).find(
      (item) => item.id === classId && item.status === "active",
    );
    const invitation = classroom?.invitations.find(
      (entry) =>
        entry.id === invitationId &&
        entry.studentEmail === studentEmail &&
        entry.status === "pending",
    );
    if (!invitation)
      return { error: "This invitation is no longer available." };
    setState((current) => ({
      ...current,
      classrooms: getClassrooms(current).map((item) => {
        if (item.id !== classId) return item;
        const alreadyMember = item.members.includes(studentEmail);
        const joined = accept && !alreadyMember;
        return {
          ...item,
          members: joined ? [...item.members, studentEmail] : item.members,
          invitations: item.invitations.map((entry) =>
            entry.id === invitationId &&
            entry.studentEmail === studentEmail &&
            entry.status === "pending"
              ? { ...entry, status: accept ? "accepted" : "declined" }
              : entry,
          ),
          joinRequests: joined
            ? item.joinRequests.map((request) =>
                request.studentEmail === studentEmail &&
                request.status === "pending"
                  ? { ...request, status: "approved" }
                  : request,
              )
            : item.joinRequests,
        };
      }),
    }));
    return { success: true };
  };
  const hasDemoAdmin = () =>
    getAccountRegistry(state).some((account) => account.role === "Admin");
  const bootstrapDemoAdmin = ({ name, email }) => {
    if (persistenceStatus !== "ready")
      return { error: "Demo data is still loading. Please try again." };
    if (hasDemoAdmin())
      return { error: "A Demo Admin has already been initialized." };
    const normalizedEmail = email.trim().toLowerCase();
    if (
      !name.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    )
      return { error: "Enter a name and a valid email address." };
    if (getAccountRegistry(state).some((item) => item.email === normalizedEmail))
      return { error: "This email already belongs to a demo account." };
    const profile = {
      name: name.trim(),
      email: normalizedEmail,
      role: "Admin",
    };
    const adminState = {
      ...state,
      profile,
      accountStatus: "active",
      registeredAt: new Date().toISOString(),
      progress: {},
      xp: 0,
      history: [],
      quizResults: {},
      preferences: { compact: false, reminders: true },
      authenticated: true,
    };
    const account = snapshotAccount(adminState);
    setState((current) => {
      const currentAccounts = getAccountRegistry(current);
      if (
        currentAccounts.some((item) => item.role === "Admin") ||
        currentAccounts.some((item) => item.email === normalizedEmail)
      )
        return current;
      return {
        ...current,
        profile,
        accountStatus: "active",
        registeredAt: account.registeredAt,
        progress: {},
        xp: 0,
        history: [],
        quizResults: {},
        preferences: adminState.preferences,
        authenticated: true,
        accounts: saveAccountSnapshot(currentAccounts, account),
      };
    });
    return { success: true };
  };
  const createTeacherRegistrationCode = ({ expiresOn, maxUses }) => {
    if (state.profile.role !== "Admin" || !state.authenticated)
      return { error: "Only an authenticated Demo Admin can create codes." };
    const expiry = new Date(`${expiresOn}T23:59:59`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(expiresOn) ||
      Number.isNaN(expiry.getTime()) ||
      expiry.getTime() < Date.now()
    )
      return { error: "Choose a valid expiration date that is not in the past." };
    if (!Number.isSafeInteger(maxUses) || maxUses < 1)
      return { error: "Maximum uses must be a positive whole number." };
    const currentCodes = getTeacherRegistrationCodes(state);
    const code = makeRegistrationCode(currentCodes);
    if (!code)
      return { error: "A unique code could not be generated. Try again." };
    const record = {
      id: code,
      code,
      createdAt: new Date().toISOString(),
      expiresOn,
      maxUses,
      usageCount: 0,
      status: "active",
      usages: [],
    };
    setState((current) => ({
      ...current,
      teacherRegistrationCodes: [
        ...getTeacherRegistrationCodes(current),
        record,
      ],
    }));
    return { success: true, code };
  };
  const revokeTeacherRegistrationCode = (codeId) => {
    if (state.profile.role !== "Admin" || !state.authenticated)
      return { error: "Only an authenticated Demo Admin can revoke codes." };
    const code = getTeacherRegistrationCodes(state).find(
      (item) => item.id === codeId,
    );
    if (!code || registrationCodeStatus(code) !== "Active")
      return { error: "Only active registration codes can be revoked." };
    setState((current) => ({
      ...current,
      teacherRegistrationCodes: getTeacherRegistrationCodes(current).map(
        (item) => item.id === codeId ? { ...item, status: "revoked" } : item,
      ),
    }));
    return { success: true };
  };
  const registerTeacherAccount = (profile, registrationCode) => {
    const email = profile.email.trim().toLowerCase();
    if (getAccountRegistry(state).some((account) => account.email === email))
      return { error: "An account already uses this email address." };
    const normalizedCode = registrationCode.trim().toUpperCase();
    const code = getTeacherRegistrationCodes(state).find(
      (item) => item.code === normalizedCode,
    );
    if (!code) return { error: "This Teacher Registration Code is invalid." };
    const status = registrationCodeStatus(code);
    if (status !== "Active")
      return { error: `This Teacher Registration Code is ${status.toLowerCase()}.` };

    const teacherProfile = { ...profile, email, role: "Teacher" };
    const teacherState = {
      ...state,
      profile: teacherProfile,
      accountStatus: "active",
      registeredAt: new Date().toISOString(),
      progress: {},
      xp: 0,
      history: [],
      quizResults: {},
      preferences: { compact: false, reminders: true },
    };
    const account = snapshotAccount(teacherState);
    setState((current) => {
      const accounts = getAccountRegistry(current);
      const latestCode = getTeacherRegistrationCodes(current).find(
        (item) => item.code === normalizedCode,
      );
      if (
        accounts.some((item) => item.email === email) ||
        !latestCode ||
        registrationCodeStatus(latestCode) !== "Active"
      )
        return current;
      const usedCode = {
        ...latestCode,
        usageCount: latestCode.usageCount + 1,
        usages: [
          ...latestCode.usages,
          { email, usedAt: new Date().toISOString() },
        ],
      };
      return {
        ...current,
        profile: teacherProfile,
        accountStatus: "active",
        registeredAt: account.registeredAt,
        progress: {},
        xp: 0,
        history: [],
        quizResults: {},
        preferences: teacherState.preferences,
        authenticated: true,
        accounts: saveAccountSnapshot(accounts, account),
        teacherRegistrationCodes: getTeacherRegistrationCodes(current).map(
          (item) => item.id === latestCode.id ? usedCode : item,
        ),
      };
    });
    return { success: true };
  };
  const submitFeedback = ({ category, subject, description, route }) => {
    const categories = [
      "Bug Report",
      "Feature Request",
      "UI/UX Improvement",
      "Content Issue",
      "Other",
    ];
    if (
      !categories.includes(category) ||
      !subject?.trim() ||
      !description?.trim()
    )
      return { error: "Complete the category, subject, and description." };
    if (persistenceStatus !== "ready")
      return { error: "Feedback storage is unavailable. Please try again." };
    const authenticated = state.authenticated === true;
    const email = authenticated ? state.profile.email?.trim().toLowerCase() : "";
    const record = {
      id:
        globalThis.crypto?.randomUUID?.() ||
        `feedback-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      category,
      subject: subject.trim(),
      description: description.trim(),
      route: typeof route === "string" ? route : "/",
      submitter: authenticated
        ? {
            email,
            role: state.profile.role || "Student",
            name: state.profile.name || "",
          }
        : { email: "", role: "Unauthenticated", name: "" },
      submittedAt: new Date().toISOString(),
      status: "New",
      statusHistory: [
        {
          status: "New",
          changedAt: new Date().toISOString(),
          changedBy: "System",
        },
      ],
      internalNotes: [],
    };
    setState((current) => ({
      ...current,
      feedback: [
        record,
        ...(Array.isArray(current.feedback) ? current.feedback : []),
      ],
    }));
    return { success: true };
  };
  const updateFeedback = (feedbackId, { status, note }) => {
    if (state.authenticated !== true || state.profile.role !== "Admin")
      return { error: "Only an authenticated Admin can manage feedback." };
    const statuses = ["New", "In Review", "Resolved", "Closed"];
    if (status && !statuses.includes(status))
      return { error: "Choose a valid feedback status." };
    if (note?.trim().length > 2000)
      return { error: "Internal notes must be 2,000 characters or fewer." };
    const existing = (Array.isArray(state.feedback) ? state.feedback : []).find(
      (item) => item.id === feedbackId,
    );
    if (!existing) return { error: "This feedback submission is unavailable." };
    const normalizedNote = note?.trim() || "";
    if (!status && !normalizedNote)
      return { error: "Choose a status or enter an internal note." };
    const updatedAt = new Date().toISOString();
    setState((current) => ({
      ...current,
      feedback: (Array.isArray(current.feedback) ? current.feedback : []).map(
        (item) => {
          if (item.id !== feedbackId) return item;
          const statusChanged = status && status !== item.status;
          return {
            ...item,
            ...(statusChanged ? { status } : {}),
            statusHistory: statusChanged
              ? [
                  ...(Array.isArray(item.statusHistory)
                    ? item.statusHistory
                    : []),
                  {
                    status,
                    changedAt: updatedAt,
                    changedBy: state.profile.email,
                  },
                ]
              : item.statusHistory,
            internalNotes: normalizedNote
              ? [
                  ...(Array.isArray(item.internalNotes)
                    ? item.internalNotes
                    : []),
                  {
                    note: normalizedNote,
                    createdAt: updatedAt,
                    createdBy: state.profile.email,
                  },
                ]
              : item.internalNotes,
          };
        },
      ),
    }));
    return { success: true };
  };
  const createBankQuestion = (question) => {
    if (persistenceStatus !== "ready")
      return { error: "Question Bank storage is not ready. Try again shortly." };
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return { error: "Only Teachers can create Question Bank records." };
    const validated = validateQuestion(question);
    if (validated.error) return validated;
    const now = new Date().toISOString();
    const record = {
      id: createQuestionId(),
      ...validated.value,
      creator: {
        email: state.profile.email.trim().toLowerCase(),
        name: state.profile.name || "",
      },
      createdAt: now,
      updatedAt: now,
      archived: false,
      archivedAt: null,
    };
    setState((current) => ({
      ...current,
      questionBank: [...getQuestionBank(current), record],
    }));
    return { success: true, question: record };
  };
  const updateBankQuestion = (questionId, changes) => {
    if (persistenceStatus !== "ready")
      return { error: "Question Bank storage is not ready. Try again shortly." };
    const role = state.profile.role;
    const email = state.profile.email?.trim().toLowerCase();
    if (
      state.authenticated !== true ||
      !["Teacher", "Admin"].includes(role)
    )
      return { error: "Only Teachers and Admins can edit Question Bank records." };
    const existing = getQuestionBank(state).find(
      (question) => question.id === questionId,
    );
    if (!existing)
      return { error: "This Question Bank record is unavailable." };
    if (role === "Teacher" && existing.creator?.email !== email)
      return { error: "Teachers can edit only questions they own." };
    const validated = validateQuestion(changes);
    if (validated.error) return validated;
    const updatedAt = new Date().toISOString();
    setState((current) => ({
      ...current,
      questionBank: getQuestionBank(current).map((question) =>
        question.id === questionId
          ? { ...question, ...validated.value, updatedAt }
          : question,
      ),
    }));
    return { success: true };
  };
  const setBankQuestionArchived = (questionId, archived) => {
    if (persistenceStatus !== "ready")
      return { error: "Question Bank storage is not ready. Try again shortly." };
    const role = state.profile.role;
    const email = state.profile.email?.trim().toLowerCase();
    if (
      state.authenticated !== true ||
      !["Teacher", "Admin"].includes(role)
    )
      return { error: "Only Teachers and Admins can archive Question Bank records." };
    if (typeof archived !== "boolean")
      return { error: "Choose whether to archive or restore the question." };
    const existing = getQuestionBank(state).find(
      (question) => question.id === questionId,
    );
    if (!existing)
      return { error: "This Question Bank record is unavailable." };
    if (role === "Teacher" && existing.creator?.email !== email)
      return { error: "Teachers can manage only questions they own." };
    const updatedAt = new Date().toISOString();
    setState((current) => ({
      ...current,
      questionBank: getQuestionBank(current).map((question) =>
        question.id === questionId
          ? {
              ...question,
              archived,
              archivedAt: archived ? updatedAt : null,
              updatedAt,
            }
          : question,
      ),
    }));
    return { success: true };
  };
  const getAssignmentsForCurrentUser = () => {
    if (state.authenticated !== true) return [];
    const role = state.profile.role;
    const email = state.profile.email?.trim().toLowerCase();
    if (role === "Teacher")
      return getAssignments(state).filter(
        (assignment) => assignment.teacherEmail === email,
      );
    if (role !== "Student") return [];
    return getAssignments(state)
      .filter(
        (assignment) =>
          ["published", "archived"].includes(assignment.status) &&
          (assignment.status === "published" ||
            getAssignmentSubmissions(state).some(
              (submission) =>
                submission.assignmentId === assignment.id &&
                submission.studentEmail === email &&
                submission.status !== "in_progress",
            )) &&
          isStudentAssignmentMember(state, assignment, email),
      )
      .map((assignment) => ({
        ...assignment,
        questions: assignment.questions.map(
          ({ correctAnswer, explanation, ...question }) => question,
        ),
      }));
  };
  const getAssignmentForCurrentUser = (assignmentId) => {
    const assignment = getAssignments(state).find(
      (item) => item.id === assignmentId,
    );
    if (!assignment || state.authenticated !== true) return null;
    const email = state.profile.email?.trim().toLowerCase();
    if (
      state.profile.role === "Teacher" &&
      assignment.teacherEmail === email
    )
      return assignment;
    if (
      state.profile.role === "Student" &&
      ["published", "archived"].includes(assignment.status) &&
      isStudentAssignmentMember(state, assignment, email) &&
      (assignment.status === "published" ||
        getAssignmentSubmissions(state).some(
          (submission) =>
            submission.assignmentId === assignment.id &&
            submission.studentEmail === email &&
            submission.status !== "in_progress",
        ))
    )
      return {
        ...assignment,
        questions: assignment.questions.map(
          ({ correctAnswer, explanation, ...question }) => question,
        ),
      };
    return null;
  };
  const getStudentAssignmentSubmission = (assignmentId) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Student"
    )
      return null;
    const studentEmail = state.profile.email.trim().toLowerCase();
    const submission = getAssignmentSubmissions(state).find(
      (item) =>
        item.assignmentId === assignmentId &&
        item.studentEmail === studentEmail,
    );
    if (!submission) return null;
    return studentSubmissionView(submission);
  };
  const getTeacherAssignmentSubmissions = (assignmentId) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return [];
    const email = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) => item.id === assignmentId && item.teacherEmail === email,
    );
    if (!assignment) return [];
    return getAssignmentSubmissions(state)
      .filter((item) => item.assignmentId === assignmentId)
      .map((submission) => {
        return {
          ...submission,
          questions: submission.questionSnapshots.map((question) => ({
            ...question,
          })),
        };
      });
  };
  const getTeacherAnalytics = () => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return null;
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const accounts = getStoredAccounts(state);
    const studentsByEmail = new Map(
      accounts
        .filter((account) => account.role === "Student")
        .map((account) => [account.email, account]),
    );
    const teacherClasses = getClassrooms(state).filter(
      (classroom) => classroom.teacherEmail === teacherEmail,
    );
    const teacherAssignments = getAssignments(state).filter(
      (assignment) => assignment.teacherEmail === teacherEmail,
    );
    const submissions = getAssignmentSubmissions(state);
    const now = Date.now();
    const attentionSince = now - 14 * 24 * 60 * 60 * 1000;

    const classRecords = teacherClasses.map((classroom) => {
      const roster = [
        ...new Set(
          (Array.isArray(classroom.members) ? classroom.members : []).filter(
            (email) => studentsByEmail.has(email),
          ),
        ),
      ];
      const classAssignments = teacherAssignments.filter(
        (assignment) =>
          assignment.classId === classroom.id &&
          (assignment.status === "published" ||
            (assignment.status === "archived" &&
              submissions.some(
                (submission) =>
                  submission.assignmentId === assignment.id &&
                  roster.includes(submission.studentEmail),
              ))),
      );
      const students = roster.map((studentEmail) => {
        const account = studentsByEmail.get(studentEmail);
        const studentSubmissions = submissions.filter(
          (submission) => submission.studentEmail === studentEmail,
        );
        const assignmentRecords = classAssignments.map((assignment) => {
          const submission = studentSubmissions.find(
            (item) => item.assignmentId === assignment.id,
          );
          const dueTime = new Date(assignment.dueDate).getTime();
          const submittedTime = submission?.submittedAt
            ? new Date(submission.submittedAt).getTime()
            : null;
          const status = submission
            ? submission.status === "graded"
              ? "Graded"
              : submission.status === "submitted"
                ? "Submitted"
                : "In Progress"
            : dueTime < now
              ? assignment.status === "published"
                ? "Overdue"
                : "Archived"
              : assignment.status === "published"
                ? "Not Started"
                : "Archived";
          return {
            id: assignment.id,
            title: assignment.title,
            dueDate: assignment.dueDate,
            totalPoints: assignment.totalPoints,
            assignmentStatus: assignment.status,
            status,
            score: submission?.score ?? null,
            submittedAt: submission?.submittedAt || null,
            late:
              submittedTime !== null &&
              Number.isFinite(dueTime) &&
              submittedTime > dueTime,
            feedback: submission?.feedback || "",
          };
        });
        const progress = account.progress || {};
        const completedLessons = Object.values(progress).reduce(
          (total, lessons) =>
            total + (Array.isArray(lessons) ? lessons.length : 0),
          0,
        );
        const quizResults = Object.entries(account.quizResults || {})
          .filter(
            ([, result]) =>
              Number.isFinite(result.score) &&
              Number.isFinite(result.total) &&
              result.total > 0,
          )
          .map(([quizId, result]) => ({
            quizId,
            score: result.score,
            total: result.total,
            percentage: Math.round((result.score / result.total) * 100),
            date: result.date || null,
          }));
        const quizScoreTotal = quizResults.reduce(
          (total, result) => total + result.score,
          0,
        );
        const quizPointsTotal = quizResults.reduce(
          (total, result) => total + result.total,
          0,
        );
        const history = (Array.isArray(account.history) ? account.history : [])
          .filter((activity) => activity && typeof activity.date === "string")
          .map((activity) => ({
            id: activity.id,
            label: activity.label,
            detail: activity.detail,
            date: activity.date,
          }));
        const datedActivity = history
          .map((activity) => new Date(activity.date).getTime())
          .filter(Number.isFinite);
        const lastActivityAt = datedActivity.length
          ? Math.max(...datedActivity)
          : null;
        const attention = [];
        for (const assignment of assignmentRecords) {
          if (
            classroom.status === "active" &&
            assignment.assignmentStatus === "published" &&
            assignment.status === "Overdue"
          )
            attention.push({
              type: "assignment",
              reason: `No submission recorded for "${assignment.title}", due ${new Date(assignment.dueDate).toLocaleDateString()}.`,
            });
          else if (
            classroom.status === "active" &&
            assignment.assignmentStatus === "published" &&
            assignment.status === "In Progress" &&
            now > new Date(assignment.dueDate).getTime()
          )
            attention.push({
              type: "assignment",
              reason: `"${assignment.title}" is still in progress after its due date.`,
            });
        }
        const averageQuizPercentage =
          quizPointsTotal > 0
            ? Math.round((quizScoreTotal / quizPointsTotal) * 100)
            : null;
        if (
          classroom.status === "active" &&
          quizResults.length >= 2 &&
          averageQuizPercentage <= 50
        )
          attention.push({
            type: "assessment",
            reason: `Average quiz performance is ${averageQuizPercentage}% across ${quizResults.length} recorded quizzes.`,
          });
        if (
          classroom.status === "active" &&
          lastActivityAt !== null &&
          lastActivityAt < attentionSince
        )
          attention.push({
            type: "activity",
            reason: `No recorded learning activity in the last 14 days; latest retained activity was ${new Date(lastActivityAt).toLocaleDateString()}.`,
          });
        return {
          email: account.email,
          name: account.profile.name || "Student",
          studentId: account.profile.studentId || "",
          progress,
          completedLessons,
          xp: Number.isFinite(account.xp) ? account.xp : 0,
          quizResults,
          averageQuizPercentage,
          history,
          lastActivityAt,
          assignments: assignmentRecords,
          attention,
        };
      });
      const expectedSubmissions =
        classAssignments.filter((assignment) => assignment.status === "published")
          .length * students.length;
      const reportableAssignmentIds = new Set(
        classAssignments
          .filter((assignment) => assignment.status === "published")
          .map((assignment) => assignment.id),
      );
      const classSubmissionRecords = submissions.filter((submission) =>
        roster.includes(submission.studentEmail) &&
        reportableAssignmentIds.has(submission.assignmentId),
      );
      const submittedCount = classSubmissionRecords.filter((submission) =>
        ["submitted", "graded"].includes(submission.status),
      ).length;
      const inProgressCount = classSubmissionRecords.filter(
        (submission) => submission.status === "in_progress",
      ).length;
      const gradedCount = classSubmissionRecords.filter(
        (submission) => submission.status === "graded",
      ).length;
      const scores = classSubmissionRecords
        .filter(
          (submission) =>
            submission.status === "graded" &&
            Number.isFinite(submission.score) &&
            Number.isFinite(submission.totalPoints) &&
            submission.totalPoints > 0,
        )
        .map((submission) => ({
          score: submission.score,
          total: submission.totalPoints,
        }));
      const quizResults = students.flatMap((student) => student.quizResults);
      const quizPoints = quizResults.reduce(
        (total, result) => total + result.total,
        0,
      );
      const quizScore = quizResults.reduce(
        (total, result) => total + result.score,
        0,
      );
      return {
        id: classroom.id,
        name: classroom.name,
        subject: classroom.subject,
        gradeLevel: classroom.gradeLevel,
        status: classroom.status,
        studentCount: students.length,
        students,
        assignments: classAssignments.map((assignment) => ({
          id: assignment.id,
          title: assignment.title,
          dueDate: assignment.dueDate,
          totalPoints: assignment.totalPoints,
          status: assignment.status,
        })),
        submissionRate:
          expectedSubmissions > 0
            ? Math.round((submittedCount / expectedSubmissions) * 100)
            : null,
        expectedSubmissions,
        submittedCount,
        inProgressCount,
        gradedCount,
        averageAssignmentPercentage:
          scores.length > 0
            ? Math.round(
                (scores.reduce((total, item) => total + item.score, 0) /
                  scores.reduce((total, item) => total + item.total, 0)) *
                  100,
              )
            : null,
        gradedSubmissionCount: scores.length,
        averageQuizPercentage:
          quizPoints > 0
            ? Math.round((quizScore / quizPoints) * 100)
            : null,
        quizCount: quizResults.length,
        quizScore,
        quizPoints,
      };
    });
    const activeClasses = classRecords.filter(
      (classroom) => classroom.status === "active",
    );
    const attentionStudents = activeClasses.flatMap((classroom) =>
      classroom.students
        .filter((student) => student.attention.length > 0)
        .map((student) => ({
          classId: classroom.id,
          className: classroom.name,
          studentEmail: student.email,
          studentName: student.name,
          reasons: student.attention,
        })),
    );
    return {
      classes: classRecords,
      activeClassCount: activeClasses.length,
      totalStudentEnrollments: new Set(
        activeClasses.flatMap((classroom) =>
          classroom.students.map((student) => student.email),
        ),
      ).size,
      attentionStudents,
    };
  };
  const createAssignment = (details) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return { error: "Only Teachers can create assignments." };
    if (persistenceStatus !== "ready")
      return { error: "Assignment storage is not ready. Try again shortly." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const classroom = getClassrooms(state).find(
      (item) =>
        item.id === details.classId &&
        item.teacherEmail === teacherEmail &&
        item.status === "active",
    );
    if (!classroom)
      return { error: "Choose an active class that you own." };
    if (!details.title?.trim() || !details.instructions?.trim())
      return { error: "Enter an assignment title and instructions." };
    const startDate = new Date(details.startDate);
    const dueDate = new Date(details.dueDate);
    if (
      !details.startDate ||
      !details.dueDate ||
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(dueDate.getTime()) ||
      dueDate.getTime() < startDate.getTime()
    )
      return { error: "Choose valid start and due dates; due date must not precede the start." };
    if (
      !Array.isArray(details.questionSelections) ||
      details.questionSelections.length === 0
    )
      return { error: "Select at least one active Question Bank question." };
    const bank = getQuestionBank(state);
    const seenQuestionIds = new Set();
    const questions = [];
    for (const selection of details.questionSelections) {
      if (seenQuestionIds.has(selection.questionId))
        return { error: "Each question may be selected only once." };
      seenQuestionIds.add(selection.questionId);
      const source = bank.find(
        (question) =>
          question.id === selection.questionId &&
          question.archived !== true,
      );
      if (!source)
        return { error: "A selected question is unavailable or archived." };
      if (!Number.isFinite(selection.points) || selection.points <= 0)
        return { error: "Each question must have a positive point value." };
      questions.push(snapshotAssignmentQuestion(source, selection.points));
    }
    const now = new Date().toISOString();
    const assignment = {
      id: createQuestionId(),
      teacherEmail,
      classId: classroom.id,
      className: classroom.name,
      title: details.title.trim(),
      instructions: details.instructions.trim(),
      questions,
      totalPoints: questions.reduce((total, question) => total + question.points, 0),
      startDate: startDate.toISOString(),
      dueDate: dueDate.toISOString(),
      allowLateSubmissions: details.allowLateSubmissions === true,
      status: "draft",
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
      archivedAt: null,
    };
    setState((current) => ({
      ...current,
      assignments: [...getAssignments(current), assignment],
    }));
    return { success: true, assignment };
  };
  const updateAssignment = (assignmentId, details) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return { error: "Only Teachers can edit assignments." };
    if (persistenceStatus !== "ready")
      return { error: "Assignment storage is not ready. Try again shortly." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const existing = getAssignments(state).find(
      (item) =>
        item.id === assignmentId &&
        item.teacherEmail === teacherEmail &&
        item.status !== "archived",
    );
    if (!existing) return { error: "This assignment is not available to edit." };
    const classroom = getClassrooms(state).find(
      (item) =>
        item.id === details.classId &&
        item.teacherEmail === teacherEmail,
    );
    if (!classroom)
      return { error: "Choose a class that you own." };
    if (!details.title?.trim() || !details.instructions?.trim())
      return { error: "Enter an assignment title and instructions." };
    const startDate = new Date(details.startDate);
    const dueDate = new Date(details.dueDate);
    if (
      !details.startDate ||
      !details.dueDate ||
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(dueDate.getTime()) ||
      dueDate.getTime() < startDate.getTime()
    )
      return { error: "Choose valid start and due dates; due date must not precede the start." };
    if (
      !Array.isArray(details.questionSelections) ||
      details.questionSelections.length === 0
    )
      return { error: "Select at least one active Question Bank question." };
    const bank = getQuestionBank(state);
    const seenQuestionIds = new Set();
    const questions = [];
    for (const selection of details.questionSelections) {
      if (seenQuestionIds.has(selection.questionId))
        return { error: "Each question may be selected only once." };
      seenQuestionIds.add(selection.questionId);
      const source = bank.find(
        (question) =>
          question.id === selection.questionId &&
          question.archived !== true,
      );
      const previousSnapshot = existing.questions.find(
        (question) => question.questionId === selection.questionId,
      );
      if (!source && !previousSnapshot)
        return { error: "A selected question is unavailable or archived." };
      if (!Number.isFinite(selection.points) || selection.points <= 0)
        return { error: "Each question must have a positive point value." };
      questions.push(
        source
          ? snapshotAssignmentQuestion(source, selection.points)
          : { ...previousSnapshot, points: selection.points },
      );
    }
    if (
      existing.status === "published" &&
      existing.classId !== classroom.id &&
      getAssignmentSubmissions(state).some(
        (submission) => submission.assignmentId === assignmentId,
      )
    )
      return {
        error: "The class cannot be changed after students have started this assignment.",
      };
    const hasSubmissions = getAssignmentSubmissions(state).some(
      (submission) => submission.assignmentId === assignmentId,
    );
    if (
      hasSubmissions &&
      JSON.stringify(questions) !== JSON.stringify(existing.questions)
    )
      return {
        error: "Question snapshots and points cannot be changed after students have started this assignment.",
      };
    const updatedAt = new Date().toISOString();
    setState((current) => ({
      ...current,
      assignments: getAssignments(current).map((item) =>
        item.id === assignmentId && item.teacherEmail === teacherEmail
          ? {
              ...item,
              classId: classroom.id,
              className: classroom.name,
              title: details.title.trim(),
              instructions: details.instructions.trim(),
              questions,
              totalPoints: questions.reduce(
                (total, question) => total + question.points,
                0,
              ),
              startDate: startDate.toISOString(),
              dueDate: dueDate.toISOString(),
              allowLateSubmissions: details.allowLateSubmissions === true,
              updatedAt,
            }
          : item,
      ),
    }));
    return { success: true };
  };
  const publishAssignment = (assignmentId) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return { error: "Only Teachers can publish assignments." };
    if (persistenceStatus !== "ready")
      return { error: "Assignment storage is not ready. Try again shortly." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) =>
        item.id === assignmentId &&
        item.teacherEmail === teacherEmail &&
        item.status !== "archived",
    );
    if (!assignment) return { error: "This assignment is not available to publish." };
    if (!assignment.questions.length || !assignment.totalPoints)
      return { error: "Add at least one scored question before publishing." };
    if (
      !getClassrooms(state).some(
        (classroom) =>
          classroom.id === assignment.classId &&
          classroom.teacherEmail === teacherEmail &&
          classroom.status === "active",
      )
    )
      return { error: "Assignments can only be published to an active class you own." };
    const now = new Date().toISOString();
    setState((current) => ({
      ...current,
      assignments: getAssignments(current).map((item) =>
        item.id === assignmentId && item.teacherEmail === teacherEmail
          ? {
              ...item,
              status: "published",
              publishedAt: item.publishedAt || now,
              updatedAt: now,
            }
          : item,
      ),
    }));
    return { success: true };
  };
  const archiveAssignment = (assignmentId) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return { error: "Only Teachers can archive assignments." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) =>
        item.id === assignmentId &&
        item.teacherEmail === teacherEmail &&
        item.status !== "archived",
    );
    if (!assignment) return { error: "This assignment is not available to archive." };
    const now = new Date().toISOString();
    setState((current) => ({
      ...current,
      assignments: getAssignments(current).map((item) =>
        item.id === assignmentId && item.teacherEmail === teacherEmail
          ? {
              ...item,
              status: "archived",
                archivedFromStatus: item.status,
                archivedAt: now,
                updatedAt: now,
            }
          : item,
      ),
    }));
    return { success: true };
  };
  const setAdminAssignmentArchived = (assignmentId, archived) => {
    if (!isAuthenticatedAdmin(state))
      return { error: "Only an authenticated Admin can manage assignments." };
    if (typeof archived !== "boolean")
      return { error: "Choose whether to archive or restore the assignment." };
    const assignment = getAssignments(state).find(
      (item) => item.id === assignmentId,
    );
    if (!assignment) return { error: "This assignment is unavailable." };
    const isArchived = assignment.status === "archived";
    if (isArchived === archived)
      return { error: `This assignment is already ${isArchived ? "archived" : "active"}.` };
    const now = new Date().toISOString();
    const actor = {
      email: state.profile.email.trim().toLowerCase(),
      name: state.profile.name,
    };
    setState((current) =>
      appendAdminActivity(
        {
          ...current,
          assignments: getAssignments(current).map((item) =>
            item.id === assignmentId
              ? archived
                ? {
                    ...item,
                    status: "archived",
                    archivedFromStatus: item.status,
                    archivedAt: now,
                    updatedAt: now,
                  }
                : {
                    ...item,
                    status:
                      item.archivedFromStatus === "published"
                        ? "published"
                        : "draft",
                    archivedFromStatus: null,
                    archivedAt: null,
                    updatedAt: now,
                  }
              : item,
          ),
        },
        actor,
        {
          action: archived ? "assignment_archived" : "assignment_restored",
          recordType: "assignment",
          recordId: assignmentId,
          summary: `${archived ? "Archived" : "Restored"} assignment ${assignment.title}`,
        },
      ),
    );
    return { success: true };
  };
  const startStudentAssignment = (assignmentId) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Student"
    )
      return { error: "Only Students can start assignments." };
    const studentEmail = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) =>
        item.id === assignmentId &&
        ["published", "archived"].includes(item.status) &&
        isStudentAssignmentMember(state, item, studentEmail),
    );
    if (!assignment) return { error: "This assignment is not available to you." };
    const existing = getAssignmentSubmissions(state).find(
      (item) =>
        item.assignmentId === assignmentId &&
        item.studentEmail === studentEmail,
    );
    if (existing) return { success: true, submission: studentSubmissionView(existing) };
    const startDate = new Date(assignment.startDate).getTime();
    if (Date.now() < startDate)
      return { error: "This assignment is not open yet." };
    if (assignment.status !== "published")
      return { error: "This archived assignment is no longer available to start." };
    if (
      !assignment.allowLateSubmissions &&
      Date.now() > new Date(assignment.dueDate).getTime()
    )
      return { error: "The deadline for this assignment has passed." };
    const now = new Date().toISOString();
    const submission = {
      id: `${assignmentId}:${studentEmail}`,
      assignmentId,
      studentEmail,
      status: "in_progress",
      answers: {},
      questionSnapshots: assignment.questions.map((question) => ({ ...question })),
      autoScore: 0,
      score: null,
      totalPoints: assignment.totalPoints,
      feedback: "",
      manualGrades: {},
      startedAt: now,
      updatedAt: now,
      submittedAt: null,
      gradedAt: null,
    };
    setState((current) => {
      const currentSubmissions = getAssignmentSubmissions(current);
      if (
        currentSubmissions.some(
          (item) =>
            item.assignmentId === assignmentId &&
            item.studentEmail === studentEmail,
        )
      )
        return current;
      return {
        ...current,
        assignmentSubmissions: [...currentSubmissions, submission],
      };
    });
    return { success: true, submission: studentSubmissionView(submission) };
  };
  const saveStudentAssignmentProgress = (assignmentId, answers) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Student"
    )
      return { error: "Only Students can save assignment progress." };
    if (!answers || typeof answers !== "object" || Array.isArray(answers))
      return { error: "Assignment answers are invalid." };
    const studentEmail = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) =>
        item.id === assignmentId &&
        ["published", "archived"].includes(item.status) &&
        isStudentAssignmentMember(state, item, studentEmail),
    );
    const submission = getAssignmentSubmissions(state).find(
      (item) =>
        item.assignmentId === assignmentId &&
        item.studentEmail === studentEmail &&
        item.status === "in_progress",
    );
    if (!assignment || !submission)
      return { error: "Start this assignment before saving progress." };
    if (assignment.status !== "published" && !submission.submittedAt)
      return { error: "This archived assignment no longer accepts new work." };
    const validIds = new Set(submission.questionSnapshots.map((item) => item.questionId));
    if (Object.keys(answers).some((questionId) => !validIds.has(questionId)))
      return { error: "Answers include an unavailable question." };
    const sanitizedAnswers = Object.fromEntries(
      Object.entries(answers).map(([questionId, answer]) => [
        questionId,
        typeof answer === "string" ? answer.slice(0, 5000) : "",
      ]),
    );
    const updatedAt = new Date().toISOString();
    setState((current) => ({
      ...current,
      assignmentSubmissions: getAssignmentSubmissions(current).map((item) =>
        item.id === submission.id
          ? { ...item, answers: sanitizedAnswers, updatedAt }
          : item,
      ),
    }));
    return { success: true };
  };
  const submitStudentAssignment = (assignmentId, answers) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Student"
    )
      return { error: "Only Students can submit assignments." };
    if (!answers || typeof answers !== "object" || Array.isArray(answers))
      return { error: "Assignment answers are invalid." };
    const studentEmail = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) =>
        item.id === assignmentId &&
        ["published", "archived"].includes(item.status) &&
        isStudentAssignmentMember(state, item, studentEmail),
    );
    const submission = getAssignmentSubmissions(state).find(
      (item) =>
        item.assignmentId === assignmentId &&
        item.studentEmail === studentEmail &&
        item.status === "in_progress",
    );
    if (!assignment || !submission)
      return { error: "Start this assignment before submitting." };
    if (assignment.status !== "published")
      return { error: "This archived assignment no longer accepts submissions." };
    if (
      !assignment.allowLateSubmissions &&
      Date.now() > new Date(assignment.dueDate).getTime()
    )
      return { error: "The deadline has passed. This assignment does not allow late submissions." };
    const snapshots = submission.questionSnapshots;
    const missingAnswer = snapshots.find(
      (question) =>
        typeof answers[question.questionId] !== "string" ||
        !answers[question.questionId].trim(),
    );
    if (missingAnswer)
      return { error: "Answer every question before submitting." };
    const sanitizedAnswers = Object.fromEntries(
      snapshots.map((question) => [
        question.questionId,
        answers[question.questionId].slice(0, 5000),
      ]),
    );
    for (const question of snapshots) {
      if (
        question.type === "Multiple Choice" &&
        !question.choices.includes(sanitizedAnswers[question.questionId])
      )
        return { error: "Choose one of the available options for every multiple-choice question." };
      if (
        question.type === "True / False" &&
        !["True", "False"].includes(sanitizedAnswers[question.questionId])
      )
        return { error: "Choose True or False for every true/false question." };
    }
    const autoScore = calculateAssignmentScore(snapshots, sanitizedAnswers);
    const hasShortAnswer = snapshots.some(
      (question) => question.type === "Short Answer",
    );
    const now = new Date().toISOString();
    const updated = {
      ...submission,
      answers: sanitizedAnswers,
      autoScore,
      score: hasShortAnswer ? null : autoScore,
      status: hasShortAnswer ? "submitted" : "graded",
      submittedAt: now,
      gradedAt: hasShortAnswer ? null : now,
      updatedAt: now,
    };
    setState((current) => ({
      ...current,
      assignmentSubmissions: getAssignmentSubmissions(current).map((item) =>
        item.id === submission.id ? updated : item,
      ),
    }));
    return { success: true, submission: studentSubmissionView(updated) };
  };
  const gradeAssignmentSubmission = (
    assignmentId,
    submissionId,
    grades,
    feedback,
  ) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return { error: "Only Teachers can grade assignment submissions." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) =>
        item.id === assignmentId && item.teacherEmail === teacherEmail,
    );
    const submission = getAssignmentSubmissions(state).find(
      (item) =>
        item.id === submissionId &&
        item.assignmentId === assignmentId &&
        ["submitted", "graded"].includes(item.status),
    );
    if (!assignment || !submission)
      return { error: "This submission is not available to grade." };
    if (!grades || typeof grades !== "object" || Array.isArray(grades))
      return { error: "Enter valid marks for short-answer questions." };
    const manualQuestions = submission.questionSnapshots.filter(
      (question) => question.type === "Short Answer",
    );
    const manualGrades = { ...submission.manualGrades };
    for (const [questionId, grade] of Object.entries(grades)) {
      const question = manualQuestions.find(
        (item) => item.questionId === questionId,
      );
      if (!question)
        return { error: "Only short-answer questions can be graded manually." };
      if (
        !grade ||
        !Number.isFinite(grade.score) ||
        grade.score < 0 ||
        grade.score > question.points
      )
        return { error: `Marks must be between 0 and ${question.points}.` };
      manualGrades[questionId] = {
        score: grade.score,
        feedback: String(grade.feedback || "").trim().slice(0, 2000),
      };
    }
    const hasAllManualGrades = manualQuestions.every(
      (question) => Number.isFinite(manualGrades[question.questionId]?.score),
    );
    const score = calculateAssignmentScore(
      submission.questionSnapshots,
      submission.answers,
      manualGrades,
    );
    const now = new Date().toISOString();
    setState((current) => ({
      ...current,
      assignmentSubmissions: getAssignmentSubmissions(current).map((item) =>
        item.id === submissionId
          ? {
              ...item,
              manualGrades,
              score,
              feedback: String(feedback || "").trim().slice(0, 5000),
              status: hasAllManualGrades ? "graded" : "submitted",
              gradedAt: hasAllManualGrades ? now : null,
              updatedAt: now,
            }
          : item,
      ),
    }));
    return { success: true };
  };
  const getParentConnectedStudents = () => {
    if (state.authenticated !== true || state.profile.role !== "Parent")
      return [];
    const parentEmail = state.profile.email.trim().toLowerCase();
    const accounts = getStoredAccounts(state);
    return getParentStudentConnections(state)
      .filter(
        (connection) =>
          connection.parentEmail === parentEmail &&
          connection.status === "approved",
      )
      .map((connection) =>
        accounts.find(
          (account) =>
            account.role === "Student" &&
            account.email === connection.studentEmail,
        ),
      )
      .filter(Boolean)
      .map((student) => ({
        email: student.email,
        name: student.profile.name,
        studentId: student.profile.studentId || "",
      }));
  };
  const getParentStudentOverview = (studentEmail) => {
    if (state.authenticated !== true || state.profile.role !== "Parent")
      return null;
    const parentEmail = state.profile.email.trim().toLowerCase();
    const normalizedStudentEmail = studentEmail?.trim().toLowerCase();
    if (
      !normalizedStudentEmail ||
      !isApprovedParentConnection(
        state,
        parentEmail,
        normalizedStudentEmail,
      )
    )
      return null;
    const student = getStoredAccounts(state).find(
      (account) =>
        account.role === "Student" &&
        account.email === normalizedStudentEmail,
    );
    if (!student) return null;
    const submissions = getAssignmentSubmissions(state).filter(
      (submission) => submission.studentEmail === normalizedStudentEmail,
    );
    const studentAssignments = getAssignments(state)
      .filter(
        (assignment) =>
          ["published", "archived"].includes(assignment.status) &&
          (assignment.status === "published" ||
            submissions.some(
              (submission) =>
                submission.assignmentId === assignment.id &&
                submission.status !== "in_progress",
            )) &&
          isStudentAssignmentMember(
            state,
            assignment,
            normalizedStudentEmail,
          ),
      )
      .map((assignment) => {
        const submission = submissions.find(
          (item) => item.assignmentId === assignment.id,
        );
        return {
          id: assignment.id,
          title: assignment.title,
          className: assignment.className,
          dueDate: assignment.dueDate,
          status: assignment.status,
          allowLateSubmissions: assignment.allowLateSubmissions,
          totalPoints: assignment.totalPoints,
          submissionStatus: submission?.status || "not_started",
          score: submission?.score ?? null,
          feedback: submission?.feedback || "",
          submittedAt: submission?.submittedAt || null,
          manualGrades: submission?.manualGrades || {},
        };
      });
    const progress = student.progress || {};
    const completedLessons = Object.values(progress).reduce(
      (total, lessons) => total + (Array.isArray(lessons) ? lessons.length : 0),
      0,
    );
    return {
      student: {
        email: student.email,
        name: student.profile.name || "Student",
        studentId: student.profile.studentId || "",
      },
      progress,
      xp: Number.isFinite(student.xp) ? student.xp : 0,
      completedLessons,
      quizResults: student.quizResults || {},
      history: Array.isArray(student.history) ? student.history : [],
      assignments: studentAssignments,
    };
  };
  const getParentGoalsForStudent = (studentEmail) => {
    if (state.authenticated !== true || state.profile.role !== "Parent")
      return [];
    const parentEmail = state.profile.email.trim().toLowerCase();
    const normalizedStudentEmail = studentEmail?.trim().toLowerCase();
    if (
      !normalizedStudentEmail ||
      !isApprovedParentConnection(
        state,
        parentEmail,
        normalizedStudentEmail,
      )
    )
      return [];
    return getParentGoals(state).filter(
      (goal) =>
        goal.parentEmail === parentEmail &&
        goal.studentEmail === normalizedStudentEmail,
    );
  };
  const saveParentGoal = (studentEmail, goal) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Parent" ||
      persistenceStatus !== "ready"
    )
      return { error: "Parent goal storage is unavailable for this account." };
    const parentEmail = state.profile.email.trim().toLowerCase();
    const normalizedStudentEmail = studentEmail?.trim().toLowerCase();
    if (
      !normalizedStudentEmail ||
      !isApprovedParentConnection(
        state,
        parentEmail,
        normalizedStudentEmail,
      )
    )
      return { error: "Goals can be managed only for an approved connected Student." };
    if (
      !goal ||
      typeof goal !== "object" ||
      typeof goal.title !== "string" ||
      !goal.title.trim()
    )
      return { error: "Enter a goal title." };
    if (typeof goal.target !== "string" || !goal.target.trim())
      return { error: "Enter a goal target." };
    const progress = Number(goal.progress);
    if (!Number.isFinite(progress) || progress < 0 || progress > 100)
      return { error: "Goal progress must be between 0 and 100." };
    const deadline = goal.deadline || "";
    if (
      deadline &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) ||
        Number.isNaN(new Date(`${deadline}T00:00:00`).getTime()))
    )
      return { error: "Enter a valid goal deadline." };
    const status =
      progress >= 100
        ? "completed"
        : progress > 0
          ? "in-progress"
          : deadline && deadline < new Date().toISOString().slice(0, 10)
            ? "overdue"
            : "not-started";
    const currentGoals = getParentGoals(state);
    const existing = goal.id
      ? currentGoals.find(
          (item) =>
            item.id === goal.id &&
            item.parentEmail === parentEmail &&
            item.studentEmail === normalizedStudentEmail,
        )
      : null;
    if (goal.id && !existing)
      return { error: "This goal is no longer available to edit." };
    const now = new Date().toISOString();
    const record = {
      id: existing?.id || createQuestionId(),
      parentEmail,
      studentEmail: normalizedStudentEmail,
      title: goal.title.trim(),
      description: String(goal.description || "").trim(),
      target: goal.target.trim(),
      deadline,
      progress,
      status,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    setState((current) => ({
      ...current,
      parentGoals: existing
        ? getParentGoals(current).map((item) =>
            item.id === existing.id ? record : item,
          )
        : [record, ...getParentGoals(current)],
    }));
    return { success: true, goal: record };
  };
  const deleteParentGoal = (studentEmail, goalId) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Parent" ||
      persistenceStatus !== "ready"
    )
      return { error: "Parent goal storage is unavailable for this account." };
    const parentEmail = state.profile.email.trim().toLowerCase();
    const normalizedStudentEmail = studentEmail?.trim().toLowerCase();
    if (
      !normalizedStudentEmail ||
      !isApprovedParentConnection(
        state,
        parentEmail,
        normalizedStudentEmail,
      )
    )
      return { error: "Goals can be managed only for an approved connected Student." };
    const existing = getParentGoals(state).some(
      (goal) =>
        goal.id === goalId &&
        goal.parentEmail === parentEmail &&
        goal.studentEmail === normalizedStudentEmail,
    );
    if (!existing) return { error: "This goal is no longer available to delete." };
    setState((current) => ({
      ...current,
      parentGoals: getParentGoals(current).filter(
        (goal) =>
          !(
            goal.id === goalId &&
            goal.parentEmail === parentEmail &&
            goal.studentEmail === normalizedStudentEmail
          ),
      ),
    }));
    return { success: true };
  };
  const logout = useCallback(() => {
    setState((current) => ({
      ...blank,
      authenticated: false,
      studentSequence: current.studentSequence,
      accounts: getStoredAccounts(current),
      parentStudentConnections: getParentStudentConnections(current),
      classrooms: getClassrooms(current),
      teacherRegistrationCodes: getTeacherRegistrationCodes(current),
      feedback: Array.isArray(current.feedback) ? current.feedback : [],
      questionBank: getQuestionBank(current),
      assignments: getAssignments(current),
      assignmentSubmissions: getAssignmentSubmissions(current),
      parentGoals: getParentGoals(current),
      adminActivity: Array.isArray(current.adminActivity)
        ? current.adminActivity
        : [],
    }));
  }, [setState]);
  const value = useMemo(
    () => ({
      state,
      setState,
      addActivity,
      updateCurrentProfile,
      completeLesson,
      resetPath,
      saveQuiz,
      deleteActivities,
      requestParentConnection,
      respondToParentConnection,
      removeParentConnection,
      createClassroom,
      updateClassroom,
      archiveClassroom,
      setAdminAccountStatus,
      setAdminClassroomStatus,
      setAdminConnectionStatus,
      inviteStudentToClass,
      requestClassroomMembership,
      respondToClassJoinRequest,
      respondToClassInvitation,
      hasDemoAdmin,
      bootstrapDemoAdmin,
      createTeacherRegistrationCode,
      revokeTeacherRegistrationCode,
      registerTeacherAccount,
      submitFeedback,
      updateFeedback,
      createBankQuestion,
      updateBankQuestion,
      setBankQuestionArchived,
      getAssignmentsForCurrentUser,
      getAssignmentForCurrentUser,
      getStudentAssignmentSubmission,
      getTeacherAssignmentSubmissions,
      getTeacherAnalytics,
      createAssignment,
      updateAssignment,
      publishAssignment,
      archiveAssignment,
      setAdminAssignmentArchived,
      startStudentAssignment,
      saveStudentAssignmentProgress,
      submitStudentAssignment,
      gradeAssignmentSubmission,
      getParentConnectedStudents,
      getParentStudentOverview,
      getParentGoalsForStudent,
      saveParentGoal,
      deleteParentGoal,
      logout,
      persistenceStatus,
      persistenceError,
    }),
    [state, persistenceStatus, persistenceError, logout],
  );
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}
export const useDemo = () => useContext(DemoContext);
export const pathPercent = (state, path) =>
  Math.round(
    ((state.progress[path.id] || []).length / path.lessons.length) * 100,
  );
