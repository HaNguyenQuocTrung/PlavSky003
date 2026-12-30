export const TOPIC_DRILL_SIZE = 8;

const text = (value) => (typeof value === "string" ? value.trim().toLowerCase() : "");
const tagsFor = (question) => [question.subject, question.skill, question.topic, question.title]
  .map(text).filter(Boolean);
const lessonTerms = (path, lesson) => [path?.title, path?.domain, lesson?.title, lesson?.topic, lesson?.skill]
  .map(text).filter(Boolean);

export function selectTopicDrillQuestions({ questions = [], path, lesson, locale = "EN", grade, difficulty, answeredIds = [], size = TOPIC_DRILL_SIZE, random = Math.random } = {}) {
  const answered = new Set(answeredIds);
  const active = questions.filter((question) => question?.scope === "system" && question.status === "active" && question.id && !answered.has(question.id));
  const terms = lessonTerms(path, lesson);
  const localeMatch = active.filter((q) => !locale || (q.locale || "EN").toUpperCase() === locale.toUpperCase());
  const gradeMatch = grade ? localeMatch.filter((q) => String(q.grade || q.level || "") === String(grade)) : localeMatch;
  const topicRank = (q) => {
    const tags = tagsFor(q);
    if (terms.some((term) => tags.includes(term))) return 2;
    if (terms.some((term) => tags.some((tag) => tag.includes(term) || term.includes(tag)))) return 1;
    return 0;
  };
  const ranked = gradeMatch.map((question) => ({ question, rank: topicRank(question) })).filter(({ rank }) => rank > 0);
  let pool = ranked.length ? ranked.filter(({ rank }) => rank === Math.max(...ranked.map((item) => item.rank))).map(({ question }) => question) : (gradeMatch.length ? gradeMatch : localeMatch.length ? localeMatch : active);
  if (Number.isFinite(Number(difficulty)) && pool.some((question) => Number.isFinite(Number(question.difficulty)))) {
    const closest = Math.min(...pool.filter((question) => Number.isFinite(Number(question.difficulty))).map((question) => Math.abs(Number(question.difficulty) - Number(difficulty))));
    pool = pool.filter((question) => !Number.isFinite(Number(question.difficulty)) || Math.abs(Number(question.difficulty) - Number(difficulty)) === closest);
  }
  const shuffled = [...pool].sort(() => random() - 0.5);
  return shuffled.slice(0, Math.max(1, Math.min(10, size)));
}
