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

function canRecoverExistingDraft(assignment) {
  if (!assignment || assignment.status !== "published") return false;
  const opensAt = Date.parse(assignment.startDate || assignment.opensAt || "");
  const dueAt = Date.parse(assignment.dueDate || assignment.dueAt || "");
  if (Number.isFinite(opensAt) && opensAt > Date.now()) return false;
  if (assignment.allowLateSubmissions !== true && Number.isFinite(dueAt) && dueAt < Date.now()) return false;
  return true;
}

const blank = {
  profile: { name: "Alex Morgan", email: "alex@plavsky.demo" },
  studentSequence: 0,
  authenticated: true,
  progress: {},
  xp: 0,
  history: codingHistorySeed,
  practiceCompletions: [],
  practiceStreak: 0,
  badges: [],
  quizResults: {},
  quizAttempts: [],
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
const awsEmptyState = {
  ...blank,
  profile: { name: "", email: "", role: "Student" },
  authenticated: false,
  history: [],
  progress: {},
  xp: 0,
  quizResults: {},
  quizAttempts: [],
  accounts: [],
};

import { createAccountId, createAuthActions, getStoredAccounts, getStudentSequence, createStudentId, getTeacherRegistrationCodes, saveAccountSnapshot, snapshotAccount } from "./demo/authDomain";
import { createClassroomActions, getClassrooms } from "./demo/classroomDomain";
import { createParentActions, getParentStudentConnections, getParentGoals } from "./demo/parentDomain";
import { createAssessmentActions, getQuestionBank, getAssignments, getAssignmentSubmissions } from "./demo/assessmentDomain";
import { createAdminActions } from "./demo/adminDomain";
import { createAnalyticsActions } from "./demo/analyticsDomain";
import { fetchAllPages, fetchSubmissionHistory, hydrateWorkspaceRepositories, invalidateSubmissionHistory, persistWorkspaceRepositories, workspaceHydrationError } from "../services/workspaceRepository";
import { notificationRepository } from "../repositories/notificationRepository";
import { IS_AWS_MODE } from "../config/appMode";
import { useAuth } from "./AuthContext";
import { workspaceMutations } from "../repositories/workspaceMutations";

export { createAccountId, getStoredAccounts, saveAccountSnapshot, snapshotAccount };

function getPracticeStreak(history = []) {
  const days = [...new Set(history.filter((item) => item.type === "PRACTICE_COMPLETED").map((item) => new Date(item.date).toDateString()).filter((value) => value !== "Invalid Date"))]
    .map((value) => new Date(value).getTime()).sort((a, b) => b - a);
  if (!days.length) return 0;
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const gap = Math.floor((todayStart - days[0]) / 86400000);
  if (gap > 1) return 0;
  let streak = 1;
  for (let index = 1; index < days.length; index += 1) {
    const difference = Math.round((days[index - 1] - days[index]) / 86400000);
    if (difference !== 1) break;
    streak += 1;
  }
  return streak;
}

export function DemoProvider({ children }) {
  const quizSubmissionKeys = useRef(new Map());
  const { session, profile: authoritativeProfile, authLoading } = useAuth();
  const [state, setStateValue] = useState(() => IS_AWS_MODE ? awsEmptyState : blank);
  const [persistenceStatus, setPersistenceStatus] = useState("initializing");
  const [persistenceError, setPersistenceError] = useState(null);
  const [workspaceRetryKey, setWorkspaceRetryKey] = useState(0);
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
    if (IS_AWS_MODE) {
      if (authLoading) return undefined;
      let active = true;
      if (!session?.user || !authoritativeProfile) {
        persistenceStatusRef.current = "ready";
        setStateValue(awsEmptyState);
        setPersistenceError(null);
        setPersistenceStatus("ready");
        return () => { active = false; };
      }
      persistenceStatusRef.current = "initializing";
      setPersistenceStatus("initializing");
      const initial = {
        ...awsEmptyState,
        profile: { id: authoritativeProfile.cognitoSub, name: authoritativeProfile.displayName, email: authoritativeProfile.email, role: authoritativeProfile.role, studentId: authoritativeProfile.studentId, ...authoritativeProfile },
        xp: authoritativeProfile.xp || 0,
        authenticated: true,
        accounts: [],
      };
      // Publish the authenticated identity immediately so lightweight admin
      // routes can render while the rest of the workspace hydrates.
      setStateValue(initial);
      hydrateWorkspaceRepositories(initial).then((hydrated) => {
        if (!active) return;
        persistenceStatusRef.current = "ready";
        setStateValue(hydrated);
        setPersistenceError(null);
        setPersistenceStatus("ready");
      }).catch((error) => {
        if (!active) return;
        persistenceStatusRef.current = "blocked";
        setPersistenceError(workspaceHydrationError(error));
        setPersistenceStatus("blocked");
      });
      return () => { active = false; };
    }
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
  }, [authLoading, session?.user?.id, authoritativeProfile, workspaceRetryKey]);

  const retryWorkspaceLoad = useCallback(() => {
    initializationStarted.current = false;
    persistenceStatusRef.current = "initializing";
    setPersistenceError(null);
    setPersistenceStatus("initializing");
    setWorkspaceRetryKey((value) => value + 1);
  }, []);

  useEffect(() => {
    if (IS_AWS_MODE) return;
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
    if (IS_AWS_MODE) return;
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
    if (IS_AWS_MODE) return;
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

  const { hasDemoAdmin, bootstrapDemoAdmin, createTeacherRegistrationCode: createTeacherRegistrationCodeAction, revokeTeacherRegistrationCode: revokeTeacherRegistrationCodeAction, registerTeacherAccount: registerTeacherAccountAction } = createAuthActions({ state, setState, persistenceStatus });
  const { createClassroom, updateClassroom, archiveClassroom, inviteStudentToClass, requestClassroomMembership: requestClassroomMembershipAction, respondToClassJoinRequest, respondToClassInvitation: respondToClassInvitationAction } = createClassroomActions({ state, setState, persistenceStatus });
  const { requestParentConnection: requestParentConnectionAction, respondToParentConnection: respondToParentConnectionAction, removeParentConnection, getParentConnectedStudents: getParentConnectedStudentsAction, getParentStudentOverview: getParentStudentOverviewAction, getParentGoalsForStudent: getParentGoalsForStudentAction, saveParentGoal, deleteParentGoal } = createParentActions({ state, setState, persistenceStatus });
  const getParentConnectedStudents = () => IS_AWS_MODE
    ? (state.parentChildren || []).map((child) => ({ email: child.studentSub, name: child.studentName, studentId: child.studentId }))
    : getParentConnectedStudentsAction();
  const getParentStudentOverview = (studentId) => {
    if (!IS_AWS_MODE) return getParentStudentOverviewAction(studentId);
    const source = state.parentOverviews?.[studentId];
    if (!source) return null;
    const progress = {};
    for (const item of source.progress || []) {
      if (!item.completed) continue;
      progress[item.pathId] ||= [];
      progress[item.pathId].push(item.lessonId);
    }
    const quizResults = Object.fromEntries((source.quizAttempts || []).map((attempt) => [attempt.quizId, { score: attempt.grade?.earned ?? 0, total: attempt.grade?.possible ?? 0, date: attempt.createdAt }]));
    const history = (source.history || []).map((item) => ({ ...item, date: item.date || item.createdAt }));
    return { student: { name: source.student?.displayName || "Student", xp: source.student?.xp || 0 }, progress, quizResults, quizAttempts: source.quizAttempts || [], assignments: source.assignments || [], history, goals: source.goals || [] };
  };
  const getParentGoalsForStudent = (studentId) => IS_AWS_MODE
    ? (state.parentOverviews?.[studentId]?.goals || []).map((goal) => ({ ...goal, target: goal.description || `${goal.targetValue} ${goal.unit || ""}`.trim(), progress: Math.min(100, Math.round(((goal.currentValue || 0) / Math.max(1, goal.targetValue || 1)) * 100)), status: goal.status === "completed" ? "completed" : (goal.currentValue || 0) > 0 ? "in-progress" : "not-started" }))
    : getParentGoalsForStudentAction(studentId);
  const saveParentGoalWorkspace = async (studentSub, goal) => {
    if (!IS_AWS_MODE) return saveParentGoal(studentSub, goal);
    if (state.authenticated !== true || state.profile.role !== "Parent") return { error: "Only an authenticated Parent can manage linked Student goals." };
    const value = { title: goal.title, description: String(goal.target || goal.description || "").trim(), targetValue: 100, currentValue: Number(goal.progress || 0), unit: "%", type: "lessons", targetCount: 100, ...(goal.deadline ? { deadline: goal.deadline } : {}) };
    try {
      const saved = goal.id ? await workspaceMutations.updateGoal(goal.id, value) : await workspaceMutations.createGoal({ ...value, studentSub });
      setState((current) => ({ ...current, parentOverviews: { ...current.parentOverviews, [studentSub]: { ...current.parentOverviews?.[studentSub], goals: goal.id ? (current.parentOverviews?.[studentSub]?.goals || []).map((item) => item.id === goal.id ? saved : item) : [saved, ...(current.parentOverviews?.[studentSub]?.goals || [])] } } }));
      return { success: true, goal: saved };
    } catch (error) { return { error: error.message }; }
  };
  const deleteParentGoalWorkspace = async (studentSub, goalId) => {
    if (!IS_AWS_MODE) return deleteParentGoal(studentSub, goalId);
    if (state.authenticated !== true || state.profile.role !== "Parent") return { error: "Only an authenticated Parent can manage linked Student goals." };
    try {
      await workspaceMutations.deleteGoal(goalId);
      setState((current) => ({ ...current, parentOverviews: { ...current.parentOverviews, [studentSub]: { ...current.parentOverviews?.[studentSub], goals: (current.parentOverviews?.[studentSub]?.goals || []).filter((item) => item.id !== goalId) } } }));
      return { success: true };
    } catch (error) { return { error: error.message }; }
  };
  const { createBankQuestion, updateBankQuestion, setBankQuestionArchived, getAssignmentsForCurrentUser, getAssignmentForCurrentUser, getStudentAssignmentSubmission, getTeacherAssignmentSubmissions, createAssignment, updateAssignment, publishAssignment: publishAssignmentAction, archiveAssignment, startStudentAssignment, saveStudentAssignmentProgress, submitStudentAssignment: submitStudentAssignmentAction, gradeAssignmentSubmission: gradeAssignmentSubmissionAction } = createAssessmentActions({ state, setState, persistenceStatus });
  const toUiQuestion = (item) => {
    const choices = item.choices || item.options || [];
    const answer = item.correctAnswer ?? item.answer;
    const type = ({ "multiple-choice": "Multiple Choice", "true-false": "True / False", "short-answer": "Short Answer", essay: "Short Answer" })[item.type] || item.type;
    const correctAnswer = type === "True / False" ? (String(answer).toLowerCase() === "true" ? "True" : "False") : Number.isInteger(answer) ? choices[answer] : typeof answer === "boolean" ? (answer ? "True" : "False") : answer;
    return { ...item, type, question: item.question || item.prompt || item.title || "", choices, correctAnswer };
  };
  const toUiAssignment = (item) => ({
    ...item,
    teacherEmail: item.teacherEmail || state.profile.email,
    classId: item.classId || item.classroomId,
    className: item.className || item.classroomName || "",
    dueDate: item.dueDate || item.dueAt || "",
    startDate: item.startDate || item.opensAt || "",
    status: item.status === "closed" ? "archived" : item.status,
    questions: (item.questions || []).map(toUiQuestion),
  });
  const workspaceUnavailable = () => persistenceStatus === "ready" ? null : { error: `Workspace data is ${persistenceStatus}. Retry after it finishes loading.` };
  const createClassroomWorkspace = async (details) => {
    if (!IS_AWS_MODE) return createClassroom(details);
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    if (state.profile.role !== "Teacher") return { error: "Only Teachers can create classes." };
    try {
      const created = await workspaceMutations.createClassroom(details);
      const classroom = { ...created, teacherEmail: state.profile.email, members: [], invitations: [], joinRequests: [], gradeLevel: created.gradeLevel || details.gradeLevel || "" };
      setState((current) => ({ ...current, classrooms: [...current.classrooms.filter((item) => item.id !== classroom.id), classroom] }));
      return { success: true, classroom };
    } catch (error) { return { error: error.message }; }
  };
  const updateClassroomWorkspace = async (classroomId, details) => {
    if (!IS_AWS_MODE) return updateClassroom(classroomId, details);
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    try {
      const updated = await workspaceMutations.updateClassroom(classroomId, details);
      setState((current) => ({ ...current, classrooms: current.classrooms.map((item) => item.id === classroomId ? { ...item, ...updated, ...details, teacherEmail: state.profile.email } : item) }));
      return { success: true, classroom: updated };
    } catch (error) { return { error: error.message }; }
  };
  const archiveClassroomWorkspace = (classroomId) => updateClassroomWorkspace(classroomId, { status: "archived" });
  const createBankQuestionWorkspace = async (value) => {
    if (!IS_AWS_MODE) return createBankQuestion(value);
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    try {
      const created = toUiQuestion(await workspaceMutations.createQuestion(value));
      const question = { ...created, creator: { email: state.profile.email, name: state.profile.name }, archived: false, archivedAt: null };
      setState((current) => ({ ...current, questionBank: [...current.questionBank.filter((item) => item.id !== question.id), question] }));
      return { success: true, question };
    } catch (error) { return { error: error.message }; }
  };
  const updateBankQuestionWorkspace = async (questionId, value) => {
    if (!IS_AWS_MODE) return updateBankQuestion(questionId, value);
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    try {
      const updated = toUiQuestion(await workspaceMutations.updateQuestion(questionId, value));
      setState((current) => ({ ...current, questionBank: current.questionBank.map((item) => item.id === questionId ? { ...item, ...updated, creator: item.creator } : item) }));
      return { success: true, question: updated };
    } catch (error) { return { error: error.message }; }
  };
  const setBankQuestionArchivedWorkspace = async (questionId, archived) => {
    if (!IS_AWS_MODE) return setBankQuestionArchived(questionId, archived);
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    try {
      await workspaceMutations.archiveQuestion(questionId, archived);
      setState((current) => ({ ...current, questionBank: current.questionBank.map((item) => item.id === questionId ? { ...item, archived, archivedAt: archived ? new Date().toISOString() : null } : item) }));
      return { success: true };
    } catch (error) { return { error: error.message }; }
  };
  const reviewBankQuestionWorkspace = async (questionId, decision) => {
    if (!IS_AWS_MODE) return { error: "System Bank review is available in the connected workspace." };
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    try {
      const updated = await workspaceMutations.reviewQuestion(questionId, decision);
      setState((current) => ({ ...current, questionBank: current.questionBank.map((item) => item.id === questionId ? { ...item, ...toUiQuestion(updated) } : item) }));
      return { success: true, question: updated };
    } catch (error) { return { error: error.message }; }
  };
  const createAssignmentWorkspace = async (details) => {
    if (!IS_AWS_MODE) return createAssignment(details);
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    try {
      const assignment = toUiAssignment(await workspaceMutations.createAssignment(details));
      setState((current) => ({ ...current, assignments: [...current.assignments, assignment] }));
      return { success: true, assignment };
    } catch (error) { return { error: error.message }; }
  };
  const updateAssignmentWorkspace = async (assignmentId, details) => {
    if (!IS_AWS_MODE) return updateAssignment(assignmentId, details);
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    try {
      const updated = toUiAssignment(await workspaceMutations.updateAssignment(assignmentId, details));
      setState((current) => ({ ...current, assignments: current.assignments.map((item) => item.id === assignmentId ? { ...item, ...updated } : item) }));
      return { success: true, assignment: updated };
    } catch (error) { return { error: error.message }; }
  };
  const publishAssignmentWorkspace = async (assignmentId) => {
    if (!IS_AWS_MODE) return publishAssignmentAction(assignmentId);
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    try {
      const updated = await workspaceMutations.publishAssignment(assignmentId);
      setState((current) => ({ ...current, assignments: current.assignments.map((item) => item.id === assignmentId ? { ...item, ...updated, status: "published" } : item) }));
      return { success: true };
    } catch (error) { return { error: error.message }; }
  };
  const archiveAssignmentWorkspace = async (assignmentId) => {
    if (!IS_AWS_MODE) return archiveAssignment(assignmentId);
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    try {
      const updated = await workspaceMutations.archiveAssignment(assignmentId);
      setState((current) => ({ ...current, assignments: current.assignments.map((item) => item.id === assignmentId ? { ...item, ...updated, status: "archived" } : item) }));
      return { success: true };
    } catch (error) { return { error: error.message }; }
  };
  const { setAdminAccountStatus, setAdminClassroomStatus: setAdminClassroomStatusDemo, setAdminConnectionStatus: setAdminConnectionStatusDemo, submitFeedback: submitFeedbackAction, updateFeedback, setAdminAssignmentArchived: setAdminAssignmentArchivedDemo } = createAdminActions({ state, setState, persistenceStatus });
  const setAdminClassroomStatus = async (classroomId, status) => {
    if (!IS_AWS_MODE) return setAdminClassroomStatusDemo(classroomId, status);
    if (state.authenticated !== true || state.profile.role !== "Admin") return { error: "Only an authenticated Admin can manage classrooms." };
    try {
      const updated = await workspaceMutations.updateClassroom(classroomId, { status });
      setState((current) => ({ ...current, classrooms: current.classrooms.map((item) => item.id === classroomId ? { ...item, ...updated, status: updated.status || status } : item) }));
      return { success: true, classroom: updated };
    } catch (error) { return { error: error.message }; }
  };
  const setAdminAssignmentArchived = async (assignmentId, archived) => {
    if (!IS_AWS_MODE) return setAdminAssignmentArchivedDemo(assignmentId, archived);
    if (state.authenticated !== true || state.profile.role !== "Admin") return { error: "Only an authenticated Admin can manage assignments." };
    const current = state.assignments.find((item) => item.id === assignmentId);
    if (!current) return { error: "This assignment is unavailable. Refresh the list and try again." };
    const status = archived ? "archived" : (current.archivedFromStatus === "published" ? "published" : "draft");
    try {
      const updated = await workspaceMutations.setAssignmentStatus(assignmentId, status);
      setState((value) => ({ ...value, assignments: value.assignments.map((item) => item.id === assignmentId ? { ...item, ...updated, status } : item) }));
      return { success: true, assignment: updated };
    } catch (error) { return { error: error.message }; }
  };
  const setAdminConnectionStatus = async (connectionId, status) => {
    if (!IS_AWS_MODE) return setAdminConnectionStatusDemo(connectionId, status);
    if (state.authenticated !== true || state.profile.role !== "Admin") return { error: "Only an authenticated Admin can manage relationships." };
    try {
      const updated = await workspaceMutations.updateParentConnection(connectionId, status);
      setState((current) => ({ ...current, parentStudentConnections: current.parentStudentConnections.map((item) => item.id === connectionId ? { ...item, ...updated, status: updated.status || status } : item) }));
      return { success: true, connection: updated };
    } catch (error) { return { error: error.message }; }
  };
  const setAdminAccountStatusWorkspace = async (accountId, statusOrRole) => {
    if (!IS_AWS_MODE) return setAdminAccountStatus(accountId, statusOrRole);
    if (state.authenticated !== true || state.profile.role !== "Admin") return { error: "Only an authenticated Admin can manage accounts." };
    const account = state.accounts.find((item) => item.profile?.id === accountId || item.email === accountId);
    if (!account) return { error: "Account not found. Refresh the directory and try again." };
    try {
      if (statusOrRole === "delete") {
        await workspaceMutations.deleteAccount(account.profile.id);
        setState((current) => ({ ...current, accounts: current.accounts.filter((item) => item.profile?.id !== account.profile.id) }));
        return { success: true, deleted: true };
      }
      const updated = statusOrRole === "banned"
        ? await workspaceMutations.banAccount(account.profile.id)
        : statusOrRole === "active"
          ? await workspaceMutations.unbanAccount(account.profile.id)
          : await workspaceMutations.updateAccount(account.profile.id, { role: statusOrRole });
      setState((current) => ({ ...current, accounts: current.accounts.map((item) => item.profile?.id === account.profile.id ? { ...item, role: updated.role || item.role, adminLevel: updated.adminLevel ?? item.adminLevel, status: updated.status || item.status, profile: { ...item.profile, role: updated.role || item.role } } : item) }));
      return { success: true, account: updated };
    } catch (error) { return { error: error.message }; }
  };
  const createTeacherRegistrationCode = async (details) => {
    if (IS_AWS_MODE) {
      try {
        const code = await workspaceMutations.createRegistrationCode({ role: "Teacher", expiresAt: new Date(`${details.expiresOn}T23:59:59`).toISOString(), maxUses: details.maxUses });
        setState((current) => ({ ...current, teacherRegistrationCodes: [{ id: code.codeHash, code: code.codeHash, codeHash: code.codeHash, role: code.role, expiresOn: details.expiresOn, createdAt: new Date().toISOString(), maxUses: code.maxUses, usageCount: 0, status: "active" }, ...(Array.isArray(current.teacherRegistrationCodes) ? current.teacherRegistrationCodes : [])] }));
        return { success: true, code: code.code, codeHash: code.codeHash };
      } catch (error) { return { error: error.message }; }
    }
    return createTeacherRegistrationCodeAction(details);
  };
  const loadTeacherRegistrationCodes = useCallback(async () => {
    if (!IS_AWS_MODE || state.profile.role !== "Admin") return;
    const records = await fetchAllPages("/api/v1/registration-codes");
    const loaded = records.map((item) => ({ ...item, id: item.codeHash || item.id, code: item.codeHash || item.id, expiresOn: typeof item.expiresAt === "number" ? new Date(item.expiresAt * 1000).toISOString().slice(0, 10) : item.expiresAt?.slice(0, 10), usageCount: item.usedCount || 0 }));
    setState((current) => ({ ...current, teacherRegistrationCodes: [...loaded, ...(current.teacherRegistrationCodes || []).filter((item) => !loaded.some((loadedItem) => loadedItem.id === item.id))] }));
  }, [setState, state.profile.role]);
  const revokeTeacherRegistrationCode = async (codeId) => {
    if (IS_AWS_MODE) {
      const record = state.teacherRegistrationCodes.find((item) => item.id === codeId || item.code === codeId);
      if (!record) return { error: "Registration code not found. Refresh the list and try again." };
      try {
        await workspaceMutations.revokeRegistrationCode(record.id);
        setState((current) => ({ ...current, teacherRegistrationCodes: current.teacherRegistrationCodes.map((item) => item.id === record.id ? { ...item, status: "revoked" } : item) }));
        return { success: true };
      } catch (error) { return { error: error.message }; }
    }
    return revokeTeacherRegistrationCodeAction(codeId);
  };
  const deleteTeacherRegistrationCode = async (codeId) => {
    const record = (Array.isArray(state.teacherRegistrationCodes) ? state.teacherRegistrationCodes : []).find((item) => item.id === codeId || item.code === codeId);
    if (!record) return { error: "Registration code not found. Refresh the list and try again." };
    try {
      if (IS_AWS_MODE) await workspaceMutations.deleteRegistrationCode(record.id);
      setState((current) => ({ ...current, teacherRegistrationCodes: (current.teacherRegistrationCodes || []).filter((item) => item.id !== record.id && item.code !== record.code) }));
      return { success: true };
    } catch (error) { return { error: error.message }; }
  };
  const notify = (userId, role, type, title, body, route, entityId, action = null) => {
    if (!userId) return;
    notificationRepository.createNotification({ userId, role, type, title, body, route, entityId, targetId: entityId, action }).catch(() => {});
  };
  const accountFor = (email) => getStoredAccounts(state).find((account) => account.email === email?.trim().toLowerCase());
  const notifyAccounts = (emails, type, title, body, route, entityId) => {
    [...new Set(emails.filter(Boolean).map((email) => email.trim().toLowerCase()))].forEach((email) => {
      const account = accountFor(email);
      if (account) notify(email, account.role, type, title, body, route, entityId);
    });
  };
  const notifyAdmins = (type, title, body, route, entityId) => notifyAccounts(getStoredAccounts(state).filter((account) => account.role === "Admin").map((account) => account.email), type, title, body, route, entityId);
  const requestParentConnection = async (studentId) => {
    if (IS_AWS_MODE) {
      try {
        const connection = await workspaceMutations.requestParentConnection(studentId);
        setState((current) => ({ ...current, parentStudentConnections: [...current.parentStudentConnections.filter((item) => item.id !== connection.id), { ...connection, parentEmail: state.profile.email, studentEmail: connection.studentSub, studentFirstName: connection.studentName, requestedAt: connection.createdAt }] }));
        return { success: true, requestId: connection.id, connection };
      } catch (error) { return { error: error.message }; }
    }
    const result = requestParentConnectionAction(studentId);
    if (result.success) {
      const student = getStoredAccounts(state).find((account) => account.role === "Student" && account.profile.studentId?.toUpperCase() === studentId.trim().toUpperCase());
      if (student) notify(student.email, "Student", "connection", { en: "Parent connection request", vi: "Yêu cầu kết nối phụ huynh" }, { en: `${state.profile.name} wants to connect with you.`, vi: `${state.profile.name} muốn kết nối với bạn.` }, "/dashboard", result.requestId, "review-connection");
    }
    return result;
  };
  const respondToParentConnection = async (requestId, status) => {
    if (IS_AWS_MODE) {
      try {
        const result = await workspaceMutations.respondToParentConnection(requestId, status);
        setState((current) => ({ ...current, parentStudentConnections: current.parentStudentConnections.map((item) => item.id === requestId ? { ...item, status: result.status } : item) }));
        return { success: true, ...result };
      } catch (error) { return { error: error.message }; }
    }
    const request = state.parentStudentConnections.find((item) => item.id === requestId);
    const result = respondToParentConnectionAction(requestId, status);
    if (result.success && status === "approved" && request) notify(request.parentEmail, "Parent", "approved", { en: "Connection approved", vi: "Đã duyệt kết nối" }, { en: `${state.profile.name} approved your connection request.`, vi: `${state.profile.name} đã duyệt yêu cầu kết nối.` }, "/parent/connections", requestId);
    return result;
  };
  const requestClassroomMembership = (classId) => {
    const result = requestClassroomMembershipAction(classId);
    if (result.success) {
      const classroom = state.classrooms.find((item) => item.id === classId);
      if (classroom) notify(classroom.teacherEmail, "Teacher", "classroom", { en: "Student wants to join your classroom", vi: "Học sinh muốn tham gia lớp học" }, { en: `${state.profile.name} requested to join ${classroom.name}.`, vi: `${state.profile.name} đã gửi yêu cầu tham gia lớp ${classroom.name}.` }, "/classrooms", classId);
    }
    return result;
  };
  const respondToClassInvitation = (classId, invitationId, accept) => {
    const classroom = state.classrooms.find((item) => item.id === classId);
    const result = respondToClassInvitationAction(classId, invitationId, accept);
    if (result.success && accept && classroom) notify(classroom.teacherEmail, "Teacher", "classroom", { en: "Student joined your classroom", vi: "Học sinh đã tham gia lớp học" }, { en: `${state.profile.name} joined ${classroom.name}.`, vi: `${state.profile.name} đã tham gia lớp ${classroom.name}.` }, "/classrooms", classId);
    return result;
  };
  const publishAssignment = async (assignmentId) => {
    const assignment = state.assignments.find((item) => item.id === assignmentId);
    const result = await publishAssignmentWorkspace(assignmentId);
    if (result.success && assignment) {
      const classroom = state.classrooms.find((item) => item.id === assignment.classId);
      notifyAccounts(classroom?.members || [], "assignment", { en: "New assignment", vi: "Bài tập mới" }, { en: `${assignment.title} is ready in ${assignment.className || classroom?.name || "your classroom"}.`, vi: `Bài tập ${assignment.title} đã có trong lớp ${assignment.className || classroom?.name || "của bạn"}.` }, "/assignments", assignmentId);
    }
    return result;
  };
  const submitStudentAssignment = async (assignmentId, answers) => {
    if (IS_AWS_MODE) {
      const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
      const assignment = state.assignments.find((item) => item.id === assignmentId);
      try {
        const submission = await workspaceMutations.submitAssignment(assignmentId, answers);
        const normalized = { ...submission, studentSub: state.profile.id, studentEmail: state.profile.email, questionSnapshots: assignment?.questions || [], questions: assignment?.questions || [], totalPoints: assignment?.totalPoints || submission.autoGrade?.possible || 0, autoScore: submission.autoGrade?.earned ?? 0, score: submission.grade?.earned ?? (submission.status === "graded" ? submission.autoGrade?.earned : null), feedback: submission.grade?.feedback || "", manualGrades: Object.fromEntries(Object.entries(submission.grade?.questionGrades || {}).map(([id, grade]) => [id, { score: typeof grade === "number" ? grade : grade.score, feedback: typeof grade === "object" ? grade.feedback || "" : "" }])) };
        setState((current) => ({ ...current, assignmentSubmissions: [...current.assignmentSubmissions.filter((item) => item.assignmentId !== assignmentId || item.studentEmail !== state.profile.email), normalized] }));
        return { success: true, submission };
      } catch (error) { return { error: error.message }; }
    }
    const assignment = state.assignments.find((item) => item.id === assignmentId);
    const result = submitStudentAssignmentAction(assignmentId, answers);
    if (result.success && assignment) {
      notify(assignment.teacherEmail, "Teacher", "submitted", { en: "Assignment submitted", vi: "Học sinh đã nộp bài" }, { en: `${state.profile.name} submitted ${assignment.title}.`, vi: `${state.profile.name} đã nộp bài ${assignment.title}.` }, `/assignments/${assignmentId}/submissions`, result.submission?.id || assignmentId, "review-submission");
      const parents = state.parentStudentConnections.filter((item) => item.studentEmail === state.profile.email?.toLowerCase() && item.status === "approved").map((item) => item.parentEmail);
      notifyAccounts(parents, "completed", { en: "Assignment completed", vi: "Đã hoàn thành bài tập" }, { en: `${state.profile.name} submitted ${assignment.title}.`, vi: `${state.profile.name} đã hoàn thành bài tập ${assignment.title}.` }, "/parent/assignments", assignmentId);
    }
    return result;
  };
  const startStudentAssignmentWorkspace = async (assignmentId, assignmentSnapshot) => {
    if (!IS_AWS_MODE) return startStudentAssignment(assignmentId);
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    const assignment = state.assignments.find((item) => item.id === assignmentId) || assignmentSnapshot;
    if (!assignment) return { error: "This assignment is not available to you." };
    try {
      const submission = await workspaceMutations.saveAssignmentDraft(assignmentId, {}, state.profile.id, canRecoverExistingDraft(assignment));
      const normalized = { ...submission, studentSub: state.profile.id, studentEmail: state.profile.email, questionSnapshots: assignment.questions, questions: assignment.questions, answers: submission.answers || {}, totalPoints: assignment.totalPoints, score: null, autoScore: 0, manualGrades: {}, feedback: "" };
      setState((current) => ({ ...current, assignmentSubmissions: [...current.assignmentSubmissions.filter((item) => item.assignmentId !== assignmentId || item.studentEmail !== state.profile.email), normalized] }));
      return { success: true, submission: normalized };
    } catch (error) { return { error: error?.message || "The assignment draft could not be started." }; }
  };
  const saveStudentAssignmentProgressWorkspace = async (assignmentId, answers) => {
    if (!IS_AWS_MODE) return saveStudentAssignmentProgress(assignmentId, answers);
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    const assignment = state.assignments.find((item) => item.id === assignmentId);
    try {
      const submission = await workspaceMutations.saveAssignmentDraft(assignmentId, answers, state.profile.id, canRecoverExistingDraft(assignment));
      const normalized = { ...submission, studentSub: state.profile.id, studentEmail: state.profile.email, questionSnapshots: assignment?.questions || [], questions: assignment?.questions || [], totalPoints: assignment?.totalPoints || 0, score: null, autoScore: 0, manualGrades: {}, feedback: "" };
      setState((current) => ({ ...current, assignmentSubmissions: [...current.assignmentSubmissions.filter((item) => item.assignmentId !== assignmentId || item.studentEmail !== state.profile.email), normalized] }));
      return { success: true, submission: normalized };
    } catch (error) { return { error: error.message }; }
  };
  const gradeAssignmentSubmission = async (assignmentId, submissionId, grades, feedback) => {
    if (IS_AWS_MODE) {
      const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
      const submission = state.assignmentSubmissions.find((item) => item.id === submissionId);
      if (!submission?.studentSub) return { error: "The submission's Student identity is unavailable. Reload the submissions list and try again." };
      try {
        const result = await workspaceMutations.gradeAssignment(assignmentId, submission.studentSub, grades, feedback);
        invalidateSubmissionHistory(assignmentId, submission.studentSub);
        setState((current) => ({ ...current, assignmentSubmissions: current.assignmentSubmissions.map((item) => item.id === submissionId ? { ...item, grade: result.grade, status: result.status, score: result.grade?.earned ?? null, totalPoints: result.grade?.possible ?? item.totalPoints, feedback: result.grade?.feedback || "", manualGrades: Object.fromEntries(Object.entries(result.grade?.questionGrades || {}).map(([id, grade]) => [id, { score: typeof grade === "number" ? grade : grade.score, feedback: typeof grade === "object" ? grade.feedback || "" : "" }])), history: undefined, historyStatus: "not_loaded" } : item) }));
        return { success: true, ...result };
      } catch (error) { return { error: error.message }; }
    }
    const submission = state.assignmentSubmissions.find((item) => item.id === submissionId);
    const assignment = state.assignments.find((item) => item.id === assignmentId);
    const result = gradeAssignmentSubmissionAction(assignmentId, submissionId, grades, feedback);
    if (result.success && submission) notify(submission.studentEmail, "Student", "graded", { en: "Assignment reviewed", vi: "Bài tập đã được nhận xét" }, { en: `${assignment?.title || "Your assignment"} has been reviewed by ${state.profile.name}.`, vi: `${assignment?.title || "Bài tập của bạn"} đã được ${state.profile.name} nhận xét.` }, "/assignments", assignmentId);
    return result;
  };
  const loadAssignmentSubmissionHistory = async (submissionId) => {
    const submission = state.assignmentSubmissions.find((item) => item.id === submissionId);
    if (!submission?.assignmentId) return { error: "Submission history is unavailable because its assignment identity is incomplete." };
    if (!IS_AWS_MODE) {
      const history = submission.history || [];
      setState((current) => ({ ...current, assignmentSubmissions: current.assignmentSubmissions.map((item) => item.id === submissionId ? { ...item, history, historyStatus: "ready" } : item) }));
      return { success: true, history };
    }
    if (!submission.studentSub) return { error: "The submission's Student identity is unavailable. Reload the submissions list and try again." };
    try {
      const history = await fetchSubmissionHistory(submission.assignmentId, submission.studentSub);
      setState((current) => ({ ...current, assignmentSubmissions: current.assignmentSubmissions.map((item) => item.id === submissionId ? { ...item, history, historyStatus: "ready" } : item) }));
      return { success: true, history };
    } catch (error) {
      setState((current) => ({ ...current, assignmentSubmissions: current.assignmentSubmissions.map((item) => item.id === submissionId ? { ...item, historyStatus: "error" } : item) }));
      return { error: error.message || "Submission history could not be loaded." };
    }
  };
  const submitFeedback = async (details) => {
    if (IS_AWS_MODE) {
      const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
      try {
        const result = await workspaceMutations.submitFeedback(details);
        return { success: true, feedbackId: result.id };
      } catch (error) { return { error: error.message }; }
    }
    const result = submitFeedbackAction(details);
    if (result.success) notifyAdmins("feedback", { en: "New feedback", vi: "Phản hồi mới" }, { en: `${details.subject} was submitted for review.`, vi: `Phản hồi ${details.subject} đang chờ xem xét.` }, "/admin/feedback", result.feedbackId);
    return result;
  };
  const updateFeedbackWorkspace = async (feedbackId, changes) => {
    if (!IS_AWS_MODE) return updateFeedback(feedbackId, changes);
    if (state.authenticated !== true || state.profile.role !== "Admin") return { error: "Only an authenticated Admin can manage feedback." };
    const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
    try {
      const updated = await workspaceMutations.updateFeedback(feedbackId, changes);
      setState((current) => ({ ...current, feedback: current.feedback.map((item) => item.id === feedbackId ? { ...item, ...updated } : item) }));
      return { success: true };
    } catch (error) { return { error: error.message }; }
  };
  const registerTeacherAccount = (...args) => {
    const result = registerTeacherAccountAction(...args);
    if (result.success) notifyAdmins("teacher", { en: "New Teacher registered", vi: "Giáo viên mới đăng ký" }, { en: `${args[0]?.name || args[0]?.email || "A Teacher"} registered with an Admin code.`, vi: `${args[0]?.name || args[0]?.email || "Một giáo viên"} đã đăng ký bằng mã quản trị.` }, "/admin/accounts", args[0]?.email?.trim().toLowerCase());
    return result;
  };
  const { getTeacherAnalytics: getTeacherAnalyticsDemo } = createAnalyticsActions({ state, setState, persistenceStatus });
  const getTeacherAnalytics = () => IS_AWS_MODE ? (state.teacherAnalytics || { classes: [], activeClassCount: 0, totalStudentEnrollments: 0, attentionStudents: [] }) : getTeacherAnalyticsDemo();
  const refreshTeacherAnalytics = async () => {
    if (!IS_AWS_MODE) return { success: true };
    try {
      const teacherAnalytics = await workspaceMutations.getTeacherAnalytics();
      setState((current) => ({ ...current, teacherAnalytics }));
      return { success: true };
    } catch (error) { return { error: error.message }; }
  };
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
  const updateCurrentProfile = async (changes) => {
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
    if (IS_AWS_MODE) {
      try {
        const updated = await workspaceMutations.updateMyProfile({ displayName: name });
        const profile = { ...state.profile, ...updated, name: updated.displayName || name };
        setState((current) => current.profile.id === state.profile.id ? { ...current, profile } : current);
        return { success: true, profile };
      } catch (error) { return { error: error.message }; }
    }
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
  const completeLesson = async (pathId, lessonId) => {
    if (IS_AWS_MODE) {
      try {
        const result = await workspaceMutations.completeLesson(lessonId);
        const alreadyCompleted = (state.progress[pathId] || []).includes(lessonId);
        const activity = { id: result.activityId || `lesson-${lessonId}-${result.completedAt || Date.now()}`, label: "Lesson completed", detail: paths.find((item) => item.id === pathId)?.lessons.find((item) => item.id === lessonId)?.title || lessonId, topic: paths.find((item) => item.id === pathId)?.title || "", date: result.completedAt || new Date().toISOString() };
        setState((current) => ({ ...current, progress: { ...current.progress, [pathId]: [...new Set([...(current.progress[pathId] || []), lessonId])] }, history: alreadyCompleted || result.alreadyCompleted ? current.history : [activity, ...current.history], xp: current.xp + (result.xpAwarded || 0) }));
        return { success: true, ...result };
      } catch (error) { return { error: error.message }; }
    }
    const path = paths.find((item) => item.id === pathId);
    const currentDone = state.progress[pathId] || [];
    const completesPath = Boolean(path && !currentDone.includes(lessonId) && path.lessons.every((lesson) => lesson.id === lessonId || currentDone.includes(lesson.id)));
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
        xp: s.xp + 10,
        history: [activity, ...s.history],
      };
    });
    if (completesPath) {
      const parents = state.parentStudentConnections.filter((item) => item.studentEmail === state.profile.email?.trim().toLowerCase() && item.status === "approved").map((item) => item.parentEmail);
      notifyAccounts(parents, "completed", { en: "Learning goal completed", vi: "Đã hoàn thành mục tiêu học tập" }, { en: `${state.profile.name} completed the ${path.title} learning path.`, vi: `${state.profile.name} đã hoàn thành lộ trình ${path.title}.` }, "/parent/progress", pathId);
    }
    return { success: true };
  };
  const completePractice = async ({ exerciseId, language = "javascript", code = "", html = "", css = "" } = {}) => {
    const id = String(exerciseId || "").trim().slice(0, 160);
    if (!id) return { error: "A valid exercise is required." };
    if (IS_AWS_MODE) {
      try {
        const result = await workspaceMutations.completePractice({ exerciseId: id, language, code, html, css });
        setState((current) => ({
          ...current,
          xp: current.xp + (result.xpAwarded || 0),
          practiceCompletions: [...new Set([...(current.practiceCompletions || []), id])],
          history: result.alreadyCompleted ? current.history : [{ id: result.activityId || `practice-${id}`, exerciseId: id, type: "PRACTICE_COMPLETED", label: "Code practice completed", detail: `${language.toUpperCase()} · ${id}`, date: result.completedAt || new Date().toISOString() }, ...current.history].slice(0, 30),
          practiceStreak: getPracticeStreak(result.alreadyCompleted ? current.history : [{ type: "PRACTICE_COMPLETED", date: result.completedAt || new Date().toISOString() }, ...current.history]),
          badges: [...new Set([...(current.badges || []), "practice-starter", ...(getPracticeStreak(result.alreadyCompleted ? current.history : [{ type: "PRACTICE_COMPLETED", date: result.completedAt || new Date().toISOString() }, ...current.history]) >= 3 ? ["practice-streak"] : [])])],
        }));
        return { success: true, ...result };
      } catch (error) { return { error: error.message }; }
    }
    if ((state.practiceCompletions || []).includes(id)) return { success: true, alreadyCompleted: true, xpAwarded: 0 };
    const now = new Date();
    const activity = { id: Date.now(), exerciseId: id, type: "PRACTICE_COMPLETED", label: "Code practice completed", detail: `${language.toUpperCase()} · ${id}`, date: now.toISOString() };
    const streak = getPracticeStreak([activity, ...state.history]);
    setState((current) => ({ ...current, xp: current.xp + 10, practiceCompletions: [...new Set([...(current.practiceCompletions || []), id])], practiceStreak: streak, badges: [...new Set([...(current.badges || []), "practice-starter", ...(streak >= 3 ? ["practice-streak"] : [])])], history: [activity, ...current.history].slice(0, 30) }));
    return { success: true, xpAwarded: 10, streak };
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
  const saveQuiz = async (quizId, score, total, answers = {}) => {
    if (IS_AWS_MODE) {
      const idempotencyKey = quizSubmissionKeys.current.get(quizId) || globalThis.crypto?.randomUUID?.() || `quiz-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      quizSubmissionKeys.current.set(quizId, idempotencyKey);
      try {
        const result = await workspaceMutations.submitQuiz(quizId, answers, idempotencyKey);
        quizSubmissionKeys.current.delete(quizId);
        const earned = result.grade?.earned ?? score;
        const possible = result.grade?.possible ?? total;
        const attempt = { ...result, answers, quizId, grade: result.grade || { earned, possible } };
        const activity = { id: result.id || `quiz-${quizId}-${Date.now()}`, label: "Quiz completed", detail: `Scored ${earned}/${possible}`, topic: result.quizTitle || paths.find((path) => `${path.id}-quiz` === quizId)?.title || "", score: earned, total: possible, date: result.createdAt || new Date().toISOString() };
        setState((current) => ({ ...current, quizResults: { ...current.quizResults, [quizId]: { score: earned, total: possible, date: attempt.createdAt, answers, attemptId: result.id } }, quizAttempts: [attempt, ...(current.quizAttempts || []).filter((item) => item.id !== result.id)], history: [activity, ...current.history.filter((item) => item.id !== result.id)], xp: current.xp + (result.xpAwarded ?? Math.round((earned / Math.max(possible, 1)) * 40)) }));
        return { success: true, result };
      } catch (error) { return { error: error.message }; }
    }
    const date = new Date().toISOString();
    const historyActivity = {
      id: Date.now(),
      label: "Quiz completed",
      detail: `Scored ${score}/${total}`,
      topic: paths.find((path) => `${path.id}-quiz` === quizId)?.title,
      date: new Date().toISOString(),
    };
    const attempt = { id: `quiz-${Date.now()}`, quizId, answers, grade: { earned: score, possible: total }, createdAt: date, status: "graded" };
    setState((s) => {
      return {
        ...s,
        quizResults: {
          ...s.quizResults,
          [quizId]: { score, total, date, answers },
        },
        quizAttempts: [attempt, ...(s.quizAttempts || [])],
        xp: s.xp + Math.round((score / Math.max(total, 1)) * 40),
        history: [historyActivity, ...s.history],
      };
    });
    return { success: true, result: attempt };
  };
  const deleteActivities = async (activities) => {
    const selectedActivities = new Set(activities);
    if (IS_AWS_MODE) {
      try {
        const records = [...selectedActivities];
        if (records.some((activity) => !activity?.id)) {
          return { error: "A selected history item is missing its activity identifier. Reload history and try again." };
        }
        await Promise.all(records.map((activity) => workspaceMutations.deleteActivity(activity.id)));
      } catch (error) { return { error: error.message }; }
    }
    setState((s) => ({
      ...s,
      history: s.history.filter(
        (activity) => !selectedActivities.has(activity),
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
      completePractice,
      resetPath,
      saveQuiz,
      deleteActivities,
      requestParentConnection,
      respondToParentConnection,
      removeParentConnection,
      removeClassroomMember: async (classroomId, studentSub) => {
        if (!IS_AWS_MODE) {
          if (!["Teacher", "Admin"].includes(state.profile.role)) return { error: "Only teaching staff can remove classroom members." };
          const classroom = state.classrooms.find((item) => item.id === classroomId);
          if (!classroom || (state.profile.role !== "Admin" && classroom.teacherEmail !== state.profile.email?.trim().toLowerCase())) return { error: "This classroom is not available to manage." };
          const hasMember = (classroom.members || []).some((member) => member === studentSub || member?.studentSub === studentSub || member?.email === studentSub);
          if (!hasMember) return { error: "This Student is not a member of the classroom." };
          setState((current) => ({ ...current, classrooms: current.classrooms.map((item) => item.id === classroomId ? { ...item, members: (item.members || []).filter((member) => member !== studentSub && member?.studentSub !== studentSub && member?.email !== studentSub) } : item) }));
          return { success: true };
        }
        const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
        try {
          const result = await workspaceMutations.removeClassroomMember(classroomId, studentSub);
          setState((current) => ({ ...current, classrooms: current.classrooms.map((item) => item.id === classroomId ? { ...item, members: (item.members || []).filter((member) => member.studentSub !== studentSub && member !== studentSub) } : item) }));
          return { success: true, ...result };
        } catch (error) { return { error: error.message }; }
      },
      joinClassroomByInviteCode: async (inviteCode) => {
        if (!IS_AWS_MODE) return { error: "Invite-code classroom joining is available only in AWS mode." };
        const unavailable = workspaceUnavailable(); if (unavailable) return unavailable;
        try {
          const result = await workspaceMutations.joinClassroom(inviteCode);
          const details = await workspaceMutations.getClassroom(result.classroomId);
          const classroom = { ...details, id: details.id || result.classroomId, teacherEmail: details.ownerSub || "", members: [state.profile.email], invitations: [], joinRequests: [], role: "member" };
          setState((current) => ({ ...current, classrooms: [...current.classrooms.filter((item) => item.id !== result.classroomId), classroom] }));
          return { success: true, ...result };
        } catch (error) { return { error: error.message }; }
      },
      createClassroom: createClassroomWorkspace,
      updateClassroom: updateClassroomWorkspace,
      archiveClassroom: archiveClassroomWorkspace,
      setAdminAccountStatus: setAdminAccountStatusWorkspace,
      setAdminClassroomStatus,
      setAdminConnectionStatus,
      inviteStudentToClass,
      requestClassroomMembership,
      respondToClassJoinRequest,
      respondToClassInvitation,
      hasDemoAdmin,
      bootstrapDemoAdmin,
      createTeacherRegistrationCode,
      loadTeacherRegistrationCodes,
      revokeTeacherRegistrationCode,
      deleteTeacherRegistrationCode,
      registerTeacherAccount,
      submitFeedback,
      updateFeedback: updateFeedbackWorkspace,
      createBankQuestion: createBankQuestionWorkspace,
      updateBankQuestion: updateBankQuestionWorkspace,
      setBankQuestionArchived: setBankQuestionArchivedWorkspace,
      reviewBankQuestion: reviewBankQuestionWorkspace,
      getAssignmentsForCurrentUser,
      getAssignmentForCurrentUser,
      getStudentAssignmentSubmission,
      getTeacherAssignmentSubmissions,
      getTeacherAnalytics,
      refreshTeacherAnalytics,
      createAssignment: createAssignmentWorkspace,
      updateAssignment: updateAssignmentWorkspace,
      publishAssignment,
      archiveAssignment: archiveAssignmentWorkspace,
      setAdminAssignmentArchived,
      startStudentAssignment: startStudentAssignmentWorkspace,
      saveStudentAssignmentProgress: saveStudentAssignmentProgressWorkspace,
      submitStudentAssignment,
      gradeAssignmentSubmission,
      loadAssignmentSubmissionHistory,
      getParentConnectedStudents,
      getParentStudentOverview,
      getParentGoalsForStudent,
      saveParentGoal: saveParentGoalWorkspace,
      deleteParentGoal: deleteParentGoalWorkspace,
      logout,
      resetDemoWorkspace,
      persistenceStatus,
      persistenceError,
      retryWorkspaceLoad,
    }),
    [state, persistenceStatus, persistenceError, logout, resetDemoWorkspace, retryWorkspaceLoad],
  );
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}
export const useDemo = () => useContext(DemoContext);
export const pathPercent = (state, path) =>
  Math.round(
    ((state.progress[path.id] || []).length / path.lessons.length) * 100,
  );
