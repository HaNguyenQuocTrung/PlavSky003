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
import { notificationRepository } from "../repositories/notificationRepository";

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

  const { hasDemoAdmin, bootstrapDemoAdmin, createTeacherRegistrationCode, revokeTeacherRegistrationCode, registerTeacherAccount: registerTeacherAccountAction } = createAuthActions({ state, setState, persistenceStatus });
  const { createClassroom, updateClassroom, archiveClassroom, inviteStudentToClass, requestClassroomMembership: requestClassroomMembershipAction, respondToClassJoinRequest, respondToClassInvitation: respondToClassInvitationAction } = createClassroomActions({ state, setState, persistenceStatus });
  const { requestParentConnection: requestParentConnectionAction, respondToParentConnection: respondToParentConnectionAction, removeParentConnection, getParentConnectedStudents, getParentStudentOverview, getParentGoalsForStudent, saveParentGoal, deleteParentGoal } = createParentActions({ state, setState, persistenceStatus });
  const { createBankQuestion, updateBankQuestion, setBankQuestionArchived, getAssignmentsForCurrentUser, getAssignmentForCurrentUser, getStudentAssignmentSubmission, getTeacherAssignmentSubmissions, createAssignment, updateAssignment, publishAssignment: publishAssignmentAction, archiveAssignment, startStudentAssignment, saveStudentAssignmentProgress, submitStudentAssignment: submitStudentAssignmentAction, gradeAssignmentSubmission: gradeAssignmentSubmissionAction } = createAssessmentActions({ state, setState, persistenceStatus });
  const { setAdminAccountStatus, setAdminClassroomStatus, setAdminConnectionStatus, submitFeedback: submitFeedbackAction, updateFeedback, setAdminAssignmentArchived } = createAdminActions({ state, setState, persistenceStatus });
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
  const requestParentConnection = (studentId) => {
    const result = requestParentConnectionAction(studentId);
    if (result.success) {
      const student = getStoredAccounts(state).find((account) => account.role === "Student" && account.profile.studentId?.toUpperCase() === studentId.trim().toUpperCase());
      if (student) notify(student.email, "Student", "connection", { en: "Parent connection request", vi: "Yêu cầu kết nối phụ huynh" }, { en: `${state.profile.name} wants to connect with you.`, vi: `${state.profile.name} muốn kết nối với bạn.` }, "/dashboard", result.requestId, "review-connection");
    }
    return result;
  };
  const respondToParentConnection = (requestId, status) => {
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
  const publishAssignment = (assignmentId) => {
    const assignment = state.assignments.find((item) => item.id === assignmentId);
    const result = publishAssignmentAction(assignmentId);
    if (result.success && assignment) {
      const classroom = state.classrooms.find((item) => item.id === assignment.classId);
      notifyAccounts(classroom?.members || [], "assignment", { en: "New assignment", vi: "Bài tập mới" }, { en: `${assignment.title} is ready in ${assignment.className || classroom?.name || "your classroom"}.`, vi: `Bài tập ${assignment.title} đã có trong lớp ${assignment.className || classroom?.name || "của bạn"}.` }, "/assignments", assignmentId);
    }
    return result;
  };
  const submitStudentAssignment = (assignmentId, answers) => {
    const assignment = state.assignments.find((item) => item.id === assignmentId);
    const result = submitStudentAssignmentAction(assignmentId, answers);
    if (result.success && assignment) {
      notify(assignment.teacherEmail, "Teacher", "submitted", { en: "Assignment submitted", vi: "Học sinh đã nộp bài" }, { en: `${state.profile.name} submitted ${assignment.title}.`, vi: `${state.profile.name} đã nộp bài ${assignment.title}.` }, `/assignments/${assignmentId}/submissions`, result.submission?.id || assignmentId, "review-submission");
      const parents = state.parentStudentConnections.filter((item) => item.studentEmail === state.profile.email?.toLowerCase() && item.status === "approved").map((item) => item.parentEmail);
      notifyAccounts(parents, "completed", { en: "Assignment completed", vi: "Đã hoàn thành bài tập" }, { en: `${state.profile.name} submitted ${assignment.title}.`, vi: `${state.profile.name} đã hoàn thành bài tập ${assignment.title}.` }, "/parent/assignments", assignmentId);
    }
    return result;
  };
  const gradeAssignmentSubmission = (assignmentId, submissionId, grades, feedback) => {
    const submission = state.assignmentSubmissions.find((item) => item.id === submissionId);
    const assignment = state.assignments.find((item) => item.id === assignmentId);
    const result = gradeAssignmentSubmissionAction(assignmentId, submissionId, grades, feedback);
    if (result.success && submission) notify(submission.studentEmail, "Student", "graded", { en: "Assignment reviewed", vi: "Bài tập đã được nhận xét" }, { en: `${assignment?.title || "Your assignment"} has been reviewed by ${state.profile.name}.`, vi: `${assignment?.title || "Bài tập của bạn"} đã được ${state.profile.name} nhận xét.` }, "/assignments", assignmentId);
    return result;
  };
  const submitFeedback = (details) => {
    const result = submitFeedbackAction(details);
    if (result.success) notifyAdmins("feedback", { en: "New feedback", vi: "Phản hồi mới" }, { en: `${details.subject} was submitted for review.`, vi: `Phản hồi ${details.subject} đang chờ xem xét.` }, "/admin/feedback", result.feedbackId);
    return result;
  };
  const registerTeacherAccount = (...args) => {
    const result = registerTeacherAccountAction(...args);
    if (result.success) notifyAdmins("teacher", { en: "New Teacher registered", vi: "Giáo viên mới đăng ký" }, { en: `${args[0]?.name || args[0]?.email || "A Teacher"} registered with an Admin code.`, vi: `${args[0]?.name || args[0]?.email || "Một giáo viên"} đã đăng ký bằng mã quản trị.` }, "/admin/accounts", args[0]?.email?.trim().toLowerCase());
    return result;
  };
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
        xp: s.xp + 25,
        history: [activity, ...s.history],
      };
    });
    if (completesPath) {
      const parents = state.parentStudentConnections.filter((item) => item.studentEmail === state.profile.email?.trim().toLowerCase() && item.status === "approved").map((item) => item.parentEmail);
      notifyAccounts(parents, "completed", { en: "Learning goal completed", vi: "Đã hoàn thành mục tiêu học tập" }, { en: `${state.profile.name} completed the ${path.title} learning path.`, vi: `${state.profile.name} đã hoàn thành lộ trình ${path.title}.` }, "/parent/progress", pathId);
    }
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
