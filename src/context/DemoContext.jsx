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
const codingHistorySeed = [
  { id: 1, label: "Lesson completed", detail: "HTML & CSS Fundamentals", date: "2026-11-20T08:00:00.000Z" },
  { id: 2, label: "Quiz completed", detail: "JavaScript Variables & Functions", date: "2026-11-19T08:00:00.000Z" },
  { id: 3, label: "Lesson completed", detail: "Python Control Flow", date: "2026-11-18T08:00:00.000Z" },
];
const legacyMathDemoTitles = new Set([
  "Adding fractions",
  "Comparing fractions",
  "Equivalent fractions",
  "Multiplication and division",
]);

function replaceLegacyMathDemoHistory(history) {
  if (!Array.isArray(history) || !history.some((activity) => legacyMathDemoTitles.has(activity.detail))) return history;
  const retained = history.filter((activity) => !legacyMathDemoTitles.has(activity.detail));
  return [...codingHistorySeed, ...retained].slice(0, 30);
}

const blank = {
  profile: { name: "Alex Morgan", email: "alex@plavsky.demo" },
  studentSequence: 0,
  authenticated: true,
  progress: {},
  xp: 0,
  history: codingHistorySeed,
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

import { createAccountId, createAuthActions, getStoredAccounts, getStudentSequence, createStudentId, getTeacherRegistrationCodes, saveAccountSnapshot, snapshotAccount } from "./demo/authDomain";
import { createClassroomActions, getClassrooms } from "./demo/classroomDomain";
import { createParentActions, getParentStudentConnections, getParentGoals } from "./demo/parentDomain";
import { createAssessmentActions, getQuestionBank, getAssignments, getAssignmentSubmissions } from "./demo/assessmentDomain";
import { createAdminActions } from "./demo/adminDomain";
import { createAnalyticsActions } from "./demo/analyticsDomain";
import { hydrateWorkspaceRepositories, persistWorkspaceRepositories } from "../services/workspaceRepository";

export { createAccountId, getStoredAccounts, saveAccountSnapshot, snapshotAccount };

export function DemoProvider({ children }) {
  const [state, setStateValue] = useState(blank);
  const [persistenceStatus, setPersistenceStatus] = useState("initializing");
  const [persistenceError, setPersistenceError] = useState(null);
  const persistenceStatusRef = useRef("initializing");
  const initializationStarted = useRef(false);
  const pendingUpdates = useRef([]);
  const repositoryWriteQueue = useRef(Promise.resolve());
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

    const initialized = {
      ...result.data,
      history: replaceLegacyMathDemoHistory(result.data.history),
      accounts: Array.isArray(result.data.accounts)
        ? result.data.accounts.map((account) => ({
          ...account,
          history: replaceLegacyMathDemoHistory(account.history),
        }))
        : result.data.accounts,
      profile: {
        ...result.data.profile,
        id: result.data.profile?.id || createAccountId(),
      },
    };
    hydrateWorkspaceRepositories(initialized).then((hydrated) => {
      const updates = pendingUpdates.current.splice(0);
      if (updates.length > 0) skipInitialWrite.current = false;
      persistenceStatusRef.current = "ready";
      setStateValue((loadedState) => updates.reduce(
        (current, update) => typeof update === "function" ? update(current) : update,
        hydrated,
      ));
      setPersistenceStatus("ready");
    }).catch((error) => {
      persistenceStatusRef.current = "blocked";
      setPersistenceError({ code: "REPOSITORY_READ_FAILED", message: error.message || "Learning repositories could not be loaded." });
      setPersistenceStatus("blocked");
    });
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
      return;
    }
    repositoryWriteQueue.current = repositoryWriteQueue.current
      .then(() => persistWorkspaceRepositories(state))
      .catch((error) => {
        persistenceStatusRef.current = "blocked";
        setPersistenceError({ code: "REPOSITORY_WRITE_FAILED", message: error.message || "Learning repositories could not be saved." });
        setPersistenceStatus("blocked");
      });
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

  const { hasDemoAdmin, bootstrapDemoAdmin, createTeacherRegistrationCode, revokeTeacherRegistrationCode, registerTeacherAccount } = createAuthActions({ state, setState, persistenceStatus });
  const { createClassroom, updateClassroom, archiveClassroom, inviteStudentToClass, requestClassroomMembership, respondToClassJoinRequest, respondToClassInvitation } = createClassroomActions({ state, setState, persistenceStatus });
  const { requestParentConnection, respondToParentConnection, removeParentConnection, getParentConnectedStudents, getParentStudentOverview, getParentGoalsForStudent, saveParentGoal, deleteParentGoal } = createParentActions({ state, setState, persistenceStatus });
  const { createBankQuestion, updateBankQuestion, setBankQuestionArchived, getAssignmentsForCurrentUser, getAssignmentForCurrentUser, getStudentAssignmentSubmission, getTeacherAssignmentSubmissions, createAssignment, updateAssignment, publishAssignment, archiveAssignment, startStudentAssignment, saveStudentAssignmentProgress, submitStudentAssignment, gradeAssignmentSubmission } = createAssessmentActions({ state, setState, persistenceStatus });
  const { setAdminAccountStatus, setAdminClassroomStatus, setAdminConnectionStatus, submitFeedback, updateFeedback, setAdminAssignmentArchived } = createAdminActions({ state, setState, persistenceStatus });
  const { getTeacherAnalytics } = createAnalyticsActions({ state, setState, persistenceStatus });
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
  const saveQuiz = (quizId, score, total, answers = {}) => {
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
            [quizId]: { score, total, date, answers },
          },
        };
      return {
        ...s,
        quizResults: {
          ...s.quizResults,
          [quizId]: { score, total, date, answers },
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
  const resetDemoWorkspace = useCallback(() => {
    try {
      globalThis.localStorage?.removeItem("plavsky-demo");
    } catch {
      // The in-memory workspace is still reset when browser storage is unavailable.
    }
    setState({ ...blank, authenticated: false });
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
      resetDemoWorkspace,
      persistenceStatus,
      persistenceError,
    }),
    [state, persistenceStatus, persistenceError, logout, resetDemoWorkspace],
  );
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}
export const useDemo = () => useContext(DemoContext);
export const pathPercent = (state, path) =>
  Math.round(
    ((state.progress[path.id] || []).length / path.lessons.length) * 100,
  );
