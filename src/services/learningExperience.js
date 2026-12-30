export const LEARNING_PROFILE_KEY = "plavsky:student-learning:v1";
export const MASTERY_STATES = ["Unseen", "In Progress", "Needs Review", "Mastered"];
export function getActiveTrackId(profile = {}, availableTrackIds = []) {
  return availableTrackIds.includes(profile.activeTrackId) ? profile.activeTrackId : (availableTrackIds[0] || "");
}

export function setActiveTrackId(profile = {}, activeTrackId, storage) {
  const next = { ...profile, activeTrackId };
  writeLearningProfile(next, storage);
  return next;
}

export function scorePlacement(responses = []) {
  const topics = responses.map((item) => {
    const correct = Math.max(0, Math.min(Number(item.correct) || 0, Number(item.total) || 0));
    const total = Math.max(0, Number(item.total) || 0);
    const accuracy = total ? Math.round((correct / total) * 100) : 0;
    return { topicId: item.topicId, correct, total, accuracy, weak: total > 0 && accuracy < 60 };
  });
  const total = topics.reduce((sum, item) => sum + item.total, 0);
  const correct = topics.reduce((sum, item) => sum + item.correct, 0);
  return { accuracy: total ? Math.round((correct / total) * 100) : 0, topics, weakAreas: topics.filter((item) => item.weak).map((item) => item.topicId) };
}

export function transitionAdaptiveSkill(skill = {}, correct, now = Date.now()) {
  const streak = correct ? Math.max(0, skill.streak || 0) + 1 : Math.min(0, skill.streak || 0) - 1;
  let difficulty = Math.max(1, Math.min(5, skill.difficulty || 2));
  if (streak >= 2) difficulty = Math.min(5, difficulty + 1);
  if (streak <= -2) difficulty = Math.max(1, difficulty - 1);
  const attempts = (skill.attempts || 0) + 1;
  const correctCount = (skill.correct || 0) + (correct ? 1 : 0);
  const accuracy = correctCount / attempts;
  const mastery = !correct || accuracy < 0.6 ? "Needs Review" : attempts >= 2 && accuracy >= 0.8 && streak > 0 ? "Mastered" : "In Progress";
  const intervals = { "Needs Review": 1, "In Progress": 3, Mastered: 14 };
  return { ...skill, difficulty, streak, attempts, correct: correctCount, accuracy: Math.round(accuracy * 100), mastery, lastPracticedAt: now, dueAt: now + (intervals[mastery] || 1) * 86400000 };
}

export function getDueReviews(skills = {}, now = Date.now()) {
  return Object.entries(skills).filter(([, skill]) => skill.mastery !== "Unseen" && (skill.dueAt || 0) <= now)
    .map(([topicId, skill]) => ({ topicId, ...skill })).sort((a, b) => (a.dueAt || 0) - (b.dueAt || 0));
}

export function readLearningProfile(storage) {
  try { const target = storage ?? globalThis.localStorage; const value = JSON.parse(target?.getItem(LEARNING_PROFILE_KEY) || "{}"); return value && typeof value === "object" ? value : {}; }
  catch { return {}; }
}

export function writeLearningProfile(profile, storage) {
  try { const target = storage ?? globalThis.localStorage; target?.setItem(LEARNING_PROFILE_KEY, JSON.stringify(profile)); return !!target; }
  catch { return false; }
}

export function chooseAdaptiveDifficulty(skill = {}) { return Math.max(1, Math.min(5, skill.difficulty || 2)); }

export function estimateLessonMinutes({ content = "", code = "", hasCheckpoint = true, drillCount = 0 } = {}) {
  const conceptMinutes = Math.max(1, Math.ceil(String(content).trim().split(/\s+/).filter(Boolean).length / 120));
  const codeMinutes = Math.max(1, Math.ceil(String(code).split("\n").filter((line) => line.trim()).length / 5));
  const checkpointMinutes = hasCheckpoint ? 2 : 0;
  const drillMinutes = Math.max(0, Number(drillCount) || 0);
  return conceptMinutes + codeMinutes + checkpointMinutes + drillMinutes;
}
