import { getStoredAccounts } from "../context/demo/authDomain";
import { assignmentRepository } from "../repositories/assignmentRepository";
import { classroomRepository } from "../repositories/classroomRepository";
import { connectionRepository } from "../repositories/connectionRepository";
import { feedbackRepository } from "../repositories/feedbackRepository";
import { progressRepository } from "../repositories/progressRepository";
import { quizRepository } from "../repositories/quizRepository";
import { IS_AWS_MODE } from "../config/appMode";
import { apiClient } from "./apiClient";

const repositories = {
  assignments: assignmentRepository,
  classrooms: classroomRepository,
  parentStudentConnections: connectionRepository,
  feedback: feedbackRepository,
};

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
    for (const [quizId, result] of Object.entries(account.quizResults || {}))
      quizzes.push({ id: `${userId}:${quizId}`, userId, quizId, ...result, result, status: "completed" });
  }
  return { progress, quizzes, accounts };
}

function learningStateForUser(records, userId, field, keyField, valueField) {
  return Object.fromEntries(records.filter((record) => record.userId === userId).map((record) => [record[keyField], record[valueField]]));
}

export async function hydrateWorkspaceRepositories(legacyState) {
  if (IS_AWS_MODE) {
    const role = legacyState.profile?.role;
    const [assignments, classroomMemberships, parentStudentConnections, progress, quizzes, registrationCodes, parentChildren] = await Promise.all([
      role === "Parent" ? Promise.resolve([]) : apiClient.get("/api/v1/assignments").then((r) => r.data || []),
      apiClient.get("/api/v1/classrooms").then((r) => r.data || []),
      role === "Teacher" ? Promise.resolve([]) : apiClient.get("/api/v1/parent/connections").then((r) => r.data || []),
      apiClient.get("/api/v1/learning/progress").then((r) => r.data || []),
      ["Student", "Admin"].includes(role) ? apiClient.get("/api/v1/quizzes/attempts").then((r) => r.data || []) : Promise.resolve([]),
      role === "Admin" ? apiClient.get("/api/v1/registration-codes").then((r) => r.data?.codes || []) : Promise.resolve([]),
      role === "Parent" ? apiClient.get("/api/v1/parent/children").then((r) => r.data || []) : Promise.resolve([]),
    ]);
    const classrooms = await Promise.all(classroomMemberships.map(async (item) => {
      const classroomId = item.id || item.classroomId;
      if (!classroomId) return item;
      const response = await apiClient.get(`/api/v1/classrooms/${encodeURIComponent(classroomId)}`);
      return response.data;
    }));
    const progressByPath = {};
    for (const record of progress) {
      if (!record.pathId || !record.lessonId) continue;
      progressByPath[record.pathId] ||= [];
      if (!progressByPath[record.pathId].includes(record.lessonId)) progressByPath[record.pathId].push(record.lessonId);
    }
    const quizResults = Object.fromEntries(quizzes.filter((record) => record.quizId).map((record) => [record.quizId, record.result || record]));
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
      progress: progressByPath,
      quizResults,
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
  const quizResults = learningStateForUser(sources.quizzes, currentUserId, "quizResults", "quizId", "result");
  const accounts = learning.accounts.map((account) => {
    const userId = account.profile.id || account.email;
    return {
      ...account,
      progress: learningStateForUser(sources.progress, userId, "progress", "pathId", "lessonIds"),
      quizResults: learningStateForUser(sources.quizzes, userId, "quizResults", "quizId", "result"),
    };
  });
  return {
    ...legacyState,
    ...Object.fromEntries(names.map((name) => [name, sources[name]])),
    progress,
    quizResults,
    accounts,
  };
}

export async function persistWorkspaceRepositories(state) {
  if (IS_AWS_MODE) return state;
  const learning = accountLearningRecords(state);
  const progress = learning.progress;
  const quizzes = learning.quizzes.map((record) => ({ ...record, result: { score: record.score, total: record.total, date: record.date, answers: record.answers } }));
  await Promise.all([
    ...Object.entries(repositories).map(([name, repository]) => repository.replaceAll(Array.isArray(state[name]) ? state[name] : [])),
    progressRepository.replaceAll(progress),
    quizRepository.replaceAll(quizzes),
  ]);
}
