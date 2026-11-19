import { getStoredAccounts } from "../context/demo/authDomain";
import { assignmentRepository } from "../repositories/assignmentRepository";
import { classroomRepository } from "../repositories/classroomRepository";
import { connectionRepository } from "../repositories/connectionRepository";
import { feedbackRepository } from "../repositories/feedbackRepository";
import { progressRepository } from "../repositories/progressRepository";
import { quizRepository } from "../repositories/quizRepository";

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
  const learning = accountLearningRecords(state);
  const progress = learning.progress;
  const quizzes = learning.quizzes.map((record) => ({ ...record, result: { score: record.score, total: record.total, date: record.date, answers: record.answers } }));
  await Promise.all([
    ...Object.entries(repositories).map(([name, repository]) => repository.replaceAll(Array.isArray(state[name]) ? state[name] : [])),
    progressRepository.replaceAll(progress),
    quizRepository.replaceAll(quizzes),
  ]);
}
