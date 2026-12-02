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
    const query = cursor ? `?limit=100&cursor=${encodeURIComponent(cursor)}` : "?limit=100";
    const response = await client.get(`${resourcePath}${query}`);
    if (Array.isArray(response.data)) records.push(...response.data);
    cursor = response.meta?.nextCursor || null;
    if (cursor && seen.has(cursor)) throw new Error(`Pagination cursor repeated while loading ${resourcePath}.`);
    if (cursor) seen.add(cursor);
  } while (cursor);
  return records;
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
    label: item.type === "QUIZ_COMPLETED" ? "Quiz completed" : item.type === "LESSON_COMPLETED" ? "Lesson completed" : item.label || "Learning activity",
    detail: item.quizTitle || item.lessonTitle || item.detail || lessonTitles.get(item.lessonId) || (item.score !== undefined ? `Scored ${item.score}/${item.total}` : item.lessonId || ""),
    topic: item.quizTitle || item.pathId || "",
    score: item.score,
    total: item.total,
    date: item.createdAt || item.date,
    type: item.type,
  })).filter((item) => item.date);
  return { progress: progressByPath, quizResults, quizAttempts, history };
}

export async function hydrateWorkspaceRepositories(legacyState) {
  if (IS_AWS_MODE) {
    const role = legacyState.profile?.role;
    const [assignments, classroomMemberships, parentStudentConnections, progress, quizzes, activityHistory, registrationCodes, parentChildren] = await Promise.all([
      role === "Parent" ? Promise.resolve([]) : apiClient.get("/api/v1/assignments").then((r) => r.data || []),
      apiClient.get("/api/v1/classrooms").then((r) => r.data || []),
      role === "Teacher" ? Promise.resolve([]) : apiClient.get("/api/v1/parent/connections").then((r) => r.data || []),
      ["Student", "Admin"].includes(role) ? fetchAllPages("/api/v1/learning/progress") : Promise.resolve([]),
      ["Student", "Admin"].includes(role) ? fetchAllPages("/api/v1/quizzes/attempts") : Promise.resolve([]),
      role === "Student" ? fetchAllPages("/api/v1/learning/history") : Promise.resolve([]),
      role === "Admin" ? apiClient.get("/api/v1/registration-codes").then((r) => r.data?.codes || []) : Promise.resolve([]),
      role === "Parent" ? apiClient.get("/api/v1/parent/children").then((r) => r.data || []) : Promise.resolve([]),
    ]);
    const classrooms = await Promise.all(classroomMemberships.map(async (item) => {
      const classroomId = item.id || item.classroomId;
      if (!classroomId) return item;
      const response = await apiClient.get(`/api/v1/classrooms/${encodeURIComponent(classroomId)}`);
      return response.data;
    }));
    const learning = normalizeStudentLearningData({ progress, quizAttempts: quizzes, activityHistory });
    const connections = parentStudentConnections.map((item) => ({
      ...item,
      parentEmail: item.parentEmail || (role === "Parent" ? legacyState.profile.email : item.parentSub),
      studentEmail: item.studentEmail || (role === "Student" ? legacyState.profile.email : item.studentSub),
      studentFirstName: item.studentFirstName || item.studentName || "Student",
      requestedAt: item.requestedAt || item.createdAt,
    }));
    const normalizedAssignments = assignments.map((item) => ({
      ...item,
      teacherEmail: item.teacherEmail || (role === "Teacher" ? legacyState.profile.email : ""),
      classId: item.classId || item.classroomId,
      className: item.className || item.classroomName || "",
      dueDate: item.dueDate || item.dueAt || "",
      allowLateSubmissions: item.allowLateSubmissions === true,
      questionSnapshots: item.questionSnapshots || item.questions || [],
    }));
    const assignmentSubmissionsRaw = role === "Teacher"
      ? (await Promise.all(assignments.map((assignment) => apiClient.get(`/api/v1/assignments/${encodeURIComponent(assignment.id)}/submissions`).then((r) => r.data || [])))).flat()
      : [];
    const assignmentSubmissions = assignmentSubmissionsRaw.map((item) => {
      const assignment = normalizedAssignments.find((candidate) => candidate.id === item.assignmentId);
      return {
        ...item,
        studentEmail: item.studentEmail || item.studentSub,
        questionSnapshots: item.questionSnapshots || assignment?.questions || [],
        manualGrades: item.manualGrades || Object.fromEntries(Object.entries(item.grade?.questionGrades || {}).map(([id, score]) => [id, { score, feedback: "" }])),
        score: item.score ?? item.grade?.earned ?? item.autoGrade?.earned ?? null,
        totalPoints: item.totalPoints ?? item.grade?.possible ?? item.autoGrade?.possible ?? assignment?.totalPoints ?? 0,
        feedback: item.feedback || item.grade?.feedback || "",
      };
    });
    const parentOverviews = role === "Parent" ? Object.fromEntries(await Promise.all(parentChildren.map(async (child) => {
      const response = await apiClient.get(`/api/v1/parent/children/${encodeURIComponent(child.studentSub)}/overview`);
      return [child.studentSub, response.data];
    }))) : {};
    return {
      ...legacyState,
      assignments: normalizedAssignments,
      classrooms: classrooms.map((item) => ({
        ...item,
        id: item.id || item.classroomId,
        members: role === "Student" ? [legacyState.profile.email] : (Array.isArray(item.members) ? item.members.map((member) => typeof member === "string" ? member : member.studentSub) : []),
        invitations: Array.isArray(item.invitations) ? item.invitations : [],
        joinRequests: Array.isArray(item.joinRequests) ? item.joinRequests : [],
        teacherEmail: item.teacherEmail || item.ownerSub || "",
        subject: item.subject || "",
        gradeLevel: item.gradeLevel || "",
        description: item.description || "",
      })),
      parentStudentConnections: connections,
      assignmentSubmissions,
      parentChildren,
      parentOverviews,
      ...learning,
      teacherRegistrationCodes: registrationCodes.map((item) => ({ ...item, id: item.codeHash || item.id, code: item.codeHash || item.id, expiresOn: item.expiresAt?.slice(0, 10), usageCount: item.usedCount || 0 })),
      accounts: [],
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
