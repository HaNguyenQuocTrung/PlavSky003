import { getStoredAccounts } from "../context/demo/authDomain";
import { assignmentRepository } from "../repositories/assignmentRepository";
import { classroomRepository } from "../repositories/classroomRepository";
import { connectionRepository } from "../repositories/connectionRepository";
import { feedbackRepository } from "../repositories/feedbackRepository";
import { progressRepository } from "../repositories/progressRepository";
import { quizRepository } from "../repositories/quizRepository";
import { IS_AWS_MODE } from "../config/appMode";
import { apiClient } from "./apiClient";
import { paths } from "../data/learningData";

const repositories = {
  assignments: assignmentRepository,
  classrooms: classroomRepository,
  parentStudentConnections: connectionRepository,
  feedback: feedbackRepository,
};

export async function fetchAllPages(resourcePath, client = apiClient) {
  const records = [];
  let cursor = null;
  const seen = new Set();
  do {
    const separator = resourcePath.includes("?") ? "&" : "?";
    const query = `${separator}limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    const response = await client.get(`${resourcePath}${query}`);
    const data = response?.data;
    const page = Array.isArray(data) ? data : [data?.items, data?.records, data?.accounts, data?.codes, data?.classrooms, data?.memberships].find(Array.isArray);
    if (page) records.push(...page.filter((item) => item && typeof item === "object"));
    cursor = response.meta?.nextCursor || null;
    if (cursor && seen.has(cursor)) throw new Error(`Pagination cursor repeated while loading ${resourcePath}.`);
    if (cursor) seen.add(cursor);
  } while (cursor);
  return records;
}

export function requireAdminAccounts(accounts) {
  if (!Array.isArray(accounts) || accounts.length === 0) {
    const error = new Error("The Admin account roster could not be loaded. Please retry or sign in again.");
    error.code = "ADMIN_ROSTER_EMPTY";
    throw error;
  }
  return accounts;
}

export function workspaceHydrationError(error) {
  const status = Number(error?.status) || 0;
  if (status === 401) return {
    code: "AUTH_REQUIRED",
    status,
    message: "Your session expired or is no longer authorized. Sign in again to load your workspace.",
  };
  return {
    code: error?.code || "API_HYDRATION_FAILED",
    status,
    message: error?.message || "Your AWS workspace could not be loaded.",
  };
}

const submissionHistoryCache = new Map();
const submissionHistoryInFlight = new Map();
const submissionHistoryVersions = new Map();
const SUBMISSION_HISTORY_TTL_MS = 5 * 60 * 1000;
const SUBMISSION_HISTORY_CACHE_LIMIT = 200;

export function fetchSubmissionHistory(assignmentId, studentSub, client = apiClient) {
  const path = `/api/v1/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(studentSub)}/history`;
  const cached = submissionHistoryCache.get(path);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value);
  if (cached) submissionHistoryCache.delete(path);
  if (submissionHistoryInFlight.has(path)) return submissionHistoryInFlight.get(path);
  const version = submissionHistoryVersions.get(path) || 0;
  let request;
  request = fetchAllPages(path, client).then((history) => {
    if ((submissionHistoryVersions.get(path) || 0) !== version) return history;
    while (submissionHistoryCache.size >= SUBMISSION_HISTORY_CACHE_LIMIT) {
      submissionHistoryCache.delete(submissionHistoryCache.keys().next().value);
    }
    submissionHistoryCache.set(path, { value: history, expiresAt: Date.now() + SUBMISSION_HISTORY_TTL_MS });
    return history;
  }).finally(() => {
    if (submissionHistoryInFlight.get(path) === request) submissionHistoryInFlight.delete(path);
  });
  submissionHistoryInFlight.set(path, request);
  return request;
}

export function invalidateSubmissionHistory(assignmentId, studentSub) {
  const path = `/api/v1/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(studentSub)}/history`;
  submissionHistoryVersions.set(path, (submissionHistoryVersions.get(path) || 0) + 1);
  submissionHistoryCache.delete(path);
  submissionHistoryInFlight.delete(path);
}

function accountLearningRecords(state) {
  const accounts = getStoredAccounts(state);
  const currentId = state.profile?.id;
  if (currentId && !accounts.some((account) => account.profile.id === currentId)) {
    accounts.push({ ...state, email: state.profile.email, role: state.profile.role, profile: state.profile });
  }
  const progress = [];
  const quizzes = [];
  for (const account of accounts) {
    const userId = account.profile.id || account.email;
    for (const [pathId, lessonIds] of Object.entries(account.progress || {}))
      progress.push({ id: `${userId}:${pathId}`, userId, pathId, lessonIds, status: "active" });
    const attempts = Array.isArray(account.quizAttempts) && account.quizAttempts.length
      ? account.quizAttempts
      : Object.entries(account.quizResults || {}).map(([quizId, result]) => ({ id: `${userId}:${quizId}`, quizId, ...result, grade: { earned: result.score, possible: result.total }, createdAt: result.date }));
    for (const attempt of attempts) {
      const quizId = attempt.quizId;
      if (!quizId) continue;
      const score = attempt.grade?.earned ?? attempt.score ?? 0;
      const total = attempt.grade?.possible ?? attempt.total ?? 0;
      const date = attempt.createdAt || attempt.date;
      quizzes.push({ ...attempt, attemptId: attempt.id || `${quizId}:${date}`, id: `${userId}:${attempt.id || `${quizId}:${date}`}`, userId, quizId, score, total, date, result: { score, total, date, answers: attempt.answers || {} }, status: "completed" });
    }
  }
  return { progress, quizzes, accounts };
}

function learningStateForUser(records, userId, field, keyField, valueField) {
  return Object.fromEntries(records.filter((record) => record.userId === userId).map((record) => [record[keyField], record[valueField]]));
}

function quizHistoryForUser(records, userId) {
  return records.filter((record) => record.userId === userId && record.quizId)
    .sort((a, b) => new Date(b.createdAt || b.date || 0) - new Date(a.createdAt || a.date || 0))
    .map(({ results: _privateResults, result, attemptId, ...attempt }) => ({ ...attempt, id: attemptId || attempt.id, answers: attempt.answers || result?.answers || {}, grade: attempt.grade || { earned: attempt.score ?? result?.score ?? 0, possible: attempt.total ?? result?.total ?? 0 }, createdAt: attempt.createdAt || attempt.date }));
}

function latestQuizResultsForUser(records, userId) {
  const ordered = records.filter((record) => record.userId === userId && record.quizId)
    .sort((a, b) => new Date(a.createdAt || a.date || 0) - new Date(b.createdAt || b.date || 0));
  return Object.fromEntries(ordered.map((record) => [record.quizId, record.result || { score: record.score ?? 0, total: record.total ?? 0, date: record.createdAt || record.date, answers: record.answers || {} }]));
}

export function normalizeStudentLearningData({ progress = [], quizAttempts: sourceAttempts = [], activityHistory = [] } = {}) {
  const progressByPath = {};
  for (const record of progress) {
    if (!record.pathId || !record.lessonId) continue;
    progressByPath[record.pathId] ||= [];
    if (!progressByPath[record.pathId].includes(record.lessonId)) progressByPath[record.pathId].push(record.lessonId);
  }
  const orderedAttempts = [...sourceAttempts].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
  const quizResults = Object.fromEntries(orderedAttempts.filter((record) => record.quizId).map((record) => [record.quizId, {
    score: record.grade?.earned ?? record.score ?? 0,
    total: record.grade?.possible ?? record.total ?? 0,
    date: record.createdAt || record.date,
    answers: record.answers || {},
    attemptId: record.id,
  }]));
  const quizAttempts = orderedAttempts.reverse().map(({ results: _privateResults, ...attempt }) => attempt);
  const lessonTitles = new Map(paths.flatMap((path) => path.lessons.map((lesson) => [lesson.id, lesson.title])));
  const history = activityHistory.map((item) => ({
    id: item.activityId || item.id || item.userSK,
    label: item.type === "QUIZ_COMPLETED" ? "Quiz completed" : item.type === "LESSON_COMPLETED" ? "Lesson completed" : item.type === "PRACTICE_COMPLETED" ? "Code practice completed" : item.label || "Learning activity",
    detail: item.quizTitle || item.lessonTitle || item.detail || item.exerciseId || lessonTitles.get(item.lessonId) || (item.score !== undefined ? `Scored ${item.score}/${item.total}` : item.lessonId || ""),
    exerciseId: item.exerciseId,
    topic: item.quizTitle || item.pathId || "",
    score: item.score,
    total: item.total,
    date: item.createdAt || item.date,
    type: item.type,
  })).filter((item) => item.date);
  return { progress: progressByPath, quizResults, quizAttempts, history };
}

export function normalizeParentConnections(items, profile, adminAccounts = []) {
  const accountBySub = new Map(adminAccounts.map((account) => [account.cognitoSub, account]));
  return items.map((item) => ({
    ...item,
    id: item.id || item.connectionId,
    parentEmail: item.parentEmail || accountBySub.get(item.parentSub)?.email || (profile.role === "Parent" ? profile.email : item.parentSub),
    studentEmail: item.studentEmail || accountBySub.get(item.studentSub)?.email || (item.studentSub === profile.id ? profile.email : item.studentSub),
    parentName: item.parentName || accountBySub.get(item.parentSub)?.displayName || "",
    studentFirstName: item.studentFirstName || item.studentName || "Student",
    requestedAt: item.requestedAt || item.createdAt,
  }));
}

export async function hydrateWorkspaceRepositories(legacyState) {
  if (IS_AWS_MODE) {
    const role = legacyState.profile?.role;
    const [assignments, classroomMemberships, parentStudentConnections, progress, quizzes, activityHistory, registrationCodes, parentChildren, questionRecords, teacherAnalytics, feedback, adminAudit, adminAccounts] = await Promise.all([
      role === "Parent" ? Promise.resolve([]) : fetchAllPages("/api/v1/assignments"),
      fetchAllPages("/api/v1/classrooms"),
      role === "Teacher" ? Promise.resolve([]) : fetchAllPages("/api/v1/parent/connections"),
      ["Student", "Admin"].includes(role) ? fetchAllPages("/api/v1/learning/progress") : Promise.resolve([]),
      ["Student", "Admin"].includes(role) ? fetchAllPages("/api/v1/quizzes/attempts") : Promise.resolve([]),
      ["Student", "Teacher", "Parent", "Admin"].includes(role) ? fetchAllPages("/api/v1/learning/history") : Promise.resolve([]),
      Promise.resolve([]), // Loaded by the Registration Codes route on demand.
      role === "Parent" ? apiClient.get("/api/v1/parent/children").then((r) => r.data || []) : Promise.resolve([]),
      role === "Teacher"
        ? Promise.all([fetchAllPages("/api/v1/questions?includeArchived=true"), fetchAllPages("/api/v1/questions?scope=system")]).then(([owned, system]) => [...owned, ...system.filter((item) => item.status === "active")])
        : role === "Admin" ? fetchAllPages("/api/v1/questions?includeArchived=true")
          : role === "Student" ? fetchAllPages("/api/v1/questions?scope=system").then((system) => system.filter((item) => item.scope === "system" && item.status === "active"))
            : Promise.resolve([]),
      ["Teacher", "Admin"].includes(role) ? apiClient.get("/api/v1/analytics/overview").then((r) => r.data) : Promise.resolve(null),
      role === "Admin" ? apiClient.get("/api/v1/feedback").then((r) => r.data || []) : Promise.resolve([]),
      role === "Admin" ? apiClient.get("/api/v1/admin/audit").then((r) => r.data || []) : Promise.resolve([]),
      role === "Admin" ? fetchAllPages("/api/v1/admin/accounts") : Promise.resolve([]),
    ]);
    const accountRoster = role === "Admin" ? requireAdminAccounts(adminAccounts) : adminAccounts;
    const classrooms = (await Promise.all(classroomMemberships.filter((item) => item && typeof item === "object").map(async (item) => {
      const classroomId = item.id || item.classroomId;
      if (!classroomId) return item;
      try {
        const response = await apiClient.get(`/api/v1/classrooms/${encodeURIComponent(classroomId)}`);
        const detail = response?.data?.classroom || response?.data?.item || response?.data;
        return detail && typeof detail === "object" ? { ...item, ...detail } : item;
      } catch (error) {
        if (Number(error?.status) === 404) return item;
        throw error;
      }
    }))).filter(Boolean);
    const learning = normalizeStudentLearningData({ progress, quizAttempts: quizzes, activityHistory });
    const accountBySub = new Map(accountRoster.map((account) => [account.cognitoSub, account]));
    const connections = normalizeParentConnections(parentStudentConnections, legacyState.profile, accountRoster);
    const normalizeQuestion = (item) => {
      const options = item.choices || item.options || [];
      const rawAnswer = item.correctAnswer ?? item.answer;
      const type = ({ "multiple-choice": "Multiple Choice", "true-false": "True / False", "short-answer": "Short Answer", essay: "Short Answer" })[item.type] || item.type;
    const correctAnswer = type === "True / False" ? (String(rawAnswer).toLowerCase() === "true" ? "True" : "False") : Number.isInteger(rawAnswer) ? options[rawAnswer] : typeof rawAnswer === "boolean" ? (rawAnswer ? "True" : "False") : rawAnswer;
      return { ...item, questionId: item.questionId || item.id, question: item.question || item.prompt || item.title || "", choices: options, correctAnswer, type };
    };
    const normalizedQuestions = questionRecords.map((item) => ({
      ...normalizeQuestion(item),
      id: item.id,
      creator: { email: item.ownerSub === legacyState.profile.id ? legacyState.profile.email : (role === "Teacher" ? legacyState.profile.email : item.ownerSub), name: item.ownerName || legacyState.profile.name },
      archived: item.status === "archived",
      currentVersion: item.currentVersion || 1,
      versions: item.versions || [],
    }));
    const normalizedAssignments = assignments.map((item) => ({
      ...item,
      teacherEmail: item.teacherEmail || accountBySub.get(item.ownerSub)?.email || (item.ownerSub === legacyState.profile.id ? legacyState.profile.email : item.ownerSub) || "",
      classId: item.classId || item.classroomId,
      className: item.className || item.classroomName || "",
      dueDate: item.dueDate || item.dueAt || "",
      startDate: item.startDate || item.opensAt || "",
      allowLateSubmissions: item.allowLateSubmissions === true,
      status: item.status === "closed" ? "archived" : item.status,
      questions: (item.questions || []).map(normalizeQuestion),
      questionSnapshots: (item.questionSnapshots || item.questions || []).map(normalizeQuestion),
    }));
    const assignmentSubmissionsRaw = ["Teacher", "Admin"].includes(role)
      ? (await Promise.all(assignments.map((assignment) => fetchAllPages(`/api/v1/assignments/${encodeURIComponent(assignment.id)}/submissions`)))).flat()
      : role === "Student"
        ? (await Promise.all(assignments.map((assignment) => apiClient.get(`/api/v1/assignments/${encodeURIComponent(assignment.id)}/submissions/${encodeURIComponent(legacyState.profile.id)}`).then((r) => r.data).catch((error) => error.status === 404 ? null : Promise.reject(error))))).filter(Boolean)
        : [];
    const assignmentSubmissions = assignmentSubmissionsRaw.map((item) => {
      const assignment = normalizedAssignments.find((candidate) => candidate.id === item.assignmentId);
      return {
        ...item,
        studentEmail: item.studentEmail || (item.studentSub === legacyState.profile.id ? legacyState.profile.email : item.studentSub),
        studentName: item.studentName || (item.studentSub === legacyState.profile.id ? legacyState.profile.name : "Student"),
        studentProfile: item.studentProfile || {},
        questionSnapshots: item.questionSnapshots || assignment?.questions || [],
        questions: (item.questionSnapshots || assignment?.questions || []).map(normalizeQuestion),
        manualGrades: item.manualGrades || Object.fromEntries(Object.entries(item.grade?.questionGrades || {}).map(([id, grade]) => [id, { score: typeof grade === "number" ? grade : grade.score, feedback: typeof grade === "object" ? grade.feedback || "" : "" }])),
        autoScore: item.autoScore ?? item.autoGrade?.earned ?? null,
        score: item.score ?? item.grade?.earned ?? (item.status === "graded" ? item.autoGrade?.earned : null) ?? null,
        totalPoints: item.totalPoints ?? item.grade?.possible ?? item.autoGrade?.possible ?? assignment?.totalPoints ?? 0,
        feedback: item.feedback || item.grade?.feedback || "",
      };
    });
    const submissionsWithHistory = assignmentSubmissions.map((submission) => ({ ...submission, history: undefined, historyStatus: "not_loaded" }));
    const parentOverviews = role === "Parent" ? Object.fromEntries(await Promise.all(parentChildren.map(async (child) => {
      const response = await apiClient.get(`/api/v1/parent/children/${encodeURIComponent(child.studentSub)}/overview`);
      return [child.studentSub, response.data];
    }))) : {};
    return {
      ...legacyState,
      assignments: normalizedAssignments,
      questionBank: normalizedQuestions,
      teacherAnalytics,
      classrooms: classrooms.map((item) => ({
        ...item,
        id: item.id || item.classroomId,
        members: role === "Student" ? [legacyState.profile?.email].filter(Boolean) : (Array.isArray(item.members) ? item.members.map((member) => typeof member === "string" ? member : member?.studentSub || member?.email).filter(Boolean) : []),
        invitations: Array.isArray(item.invitations) ? item.invitations : [],
        joinRequests: Array.isArray(item.joinRequests) ? item.joinRequests : [],
        teacherEmail: item.teacherEmail || accountBySub.get(item.ownerSub)?.email || (item.ownerSub === legacyState.profile.id ? legacyState.profile.email : item.ownerSub) || "",
        subject: item.subject || "",
        gradeLevel: item.gradeLevel || "",
        description: item.description || "",
      })),
      parentStudentConnections: connections,
      assignmentSubmissions: submissionsWithHistory,
      parentChildren,
      parentOverviews,
      feedback,
      adminActivity: adminAudit.map((item) => ({ id: item.id, action: item.action, recordType: item.target?.feedbackId ? "feedback" : item.target?.userSub ? "account" : item.target?.connectionId ? "parent_student_connection" : item.target?.codeHash ? "registration_code" : "admin", recordId: item.target?.feedbackId || item.target?.userSub || item.target?.connectionId || item.target?.codeHash || "", summary: String(item.action || "Admin action").replaceAll(".", " "), actorName: accountBySub.get(item.adminSub)?.displayName || (item.adminSub === legacyState.profile?.id ? legacyState.profile?.name : "Admin"), actorEmail: accountBySub.get(item.adminSub)?.email || (item.adminSub === legacyState.profile?.id ? legacyState.profile?.email : ""), timestamp: item.createdAt, changes: item.changes })),
      ...learning,
      teacherRegistrationCodes: registrationCodes.map((item) => ({ ...item, id: item.codeHash || item.id, code: item.codeHash || item.id, expiresOn: typeof item.expiresAt === "number" ? new Date(item.expiresAt * 1000).toISOString().slice(0, 10) : item.expiresAt?.slice(0, 10), usageCount: item.usedCount || 0 })),
      accounts: accountRoster.map((item) => ({ email: item.email, role: item.role, adminLevel: item.adminLevel || null, status: item.status, profile: { id: item.cognitoSub, email: item.email, role: item.role, name: item.displayName, studentId: item.studentId }, createdAt: item.createdAt, updatedAt: item.updatedAt })),
    };
  }
  const names = Object.keys(repositories);
  const globalRecords = await Promise.all(names.map((name) => repositories[name].list()));
  const learning = accountLearningRecords(legacyState);
  const [progressRecords, quizRecords] = await Promise.all([progressRepository.list(), quizRepository.list()]);
  const sources = {
    assignments: globalRecords[0].length ? globalRecords[0] : legacyState.assignments || [],
    classrooms: globalRecords[1].length ? globalRecords[1] : legacyState.classrooms || [],
    parentStudentConnections: globalRecords[2].length ? globalRecords[2] : legacyState.parentStudentConnections || [],
    feedback: globalRecords[3].length ? globalRecords[3] : legacyState.feedback || [],
    progress: progressRecords.length ? progressRecords : learning.progress,
    quizzes: quizRecords.length ? quizRecords : learning.quizzes,
  };
  await Promise.all([
    ...names.map((name, index) => globalRecords[index].length ? Promise.resolve() : repositories[name].replaceAll(sources[name])),
    progressRecords.length ? Promise.resolve() : progressRepository.replaceAll(sources.progress),
    quizRecords.length ? Promise.resolve() : quizRepository.replaceAll(sources.quizzes),
  ]);
  const currentUserId = legacyState.profile?.id || legacyState.profile?.email;
  const progress = learningStateForUser(sources.progress, currentUserId, "progress", "pathId", "lessonIds");
  const quizResults = latestQuizResultsForUser(sources.quizzes, currentUserId);
  const quizAttempts = quizHistoryForUser(sources.quizzes, currentUserId);
  const accounts = learning.accounts.map((account) => {
    const userId = account.profile.id || account.email;
    return {
      ...account,
      progress: learningStateForUser(sources.progress, userId, "progress", "pathId", "lessonIds"),
      quizResults: latestQuizResultsForUser(sources.quizzes, userId),
      quizAttempts: quizHistoryForUser(sources.quizzes, userId),
    };
  });
  return {
    ...legacyState,
    ...Object.fromEntries(names.map((name) => [name, sources[name]])),
    progress,
    quizResults,
    quizAttempts,
    accounts,
  };
}

export async function persistWorkspaceRepositories(state) {
  if (IS_AWS_MODE) return state;
  const learning = accountLearningRecords(state);
  const progress = learning.progress;
  const quizzes = learning.quizzes;
  await Promise.all([
    ...Object.entries(repositories).map(([name, repository]) => repository.replaceAll(Array.isArray(state[name]) ? state[name] : [])),
    progressRepository.replaceAll(progress),
    quizRepository.replaceAll(quizzes),
  ]);
}
