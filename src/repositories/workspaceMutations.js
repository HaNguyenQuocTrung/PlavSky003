import { IS_AWS_MODE } from "../config/appMode";
import { apiClient } from "../services/apiClient";

const data = async (request) => (await request).data;
const pathId = (value) => encodeURIComponent(String(value));
const questionType = (value) => ({ "Multiple Choice": "multiple-choice", "True / False": "true-false", "Short Answer": "short-answer", "Essay": "essay" })[value] || value;
const questionPayload = (value) => ({
  title: String(value.question || value.title || "Question").trim().slice(0, 180),
  prompt: String(value.question || value.prompt || "").trim(),
  type: questionType(value.type),
  options: value.type === "True / False" ? ["True", "False"] : (value.choices || value.options || []),
  answer: value.type === "True / False" ? String(value.correctAnswer ?? value.answer ?? "").toLowerCase() : (value.correctAnswer ?? value.answer),
  explanation: value.explanation || "",
  points: Number.isFinite(value.points) && value.points > 0 ? value.points : 1,
  tags: value.tags || [],
  difficulty: value.difficulty || "Easy",
  subject: value.subject || "",
  topic: value.topic || "",
  level: value.level || "",
  ...(value.grade || value.level ? { grade: value.grade || value.level } : {}),
  ...(value.skill || value.topic ? { skill: value.skill || value.topic } : {}),
  ...(value.locale ? { locale: value.locale } : {}),
  ...(value.scope ? { scope: value.scope } : {}),
});
const assignmentPayload = (value, status) => ({
  title: value.title,
  instructions: value.instructions || "",
  classroomId: value.classId || value.classroomId,
  questionIds: (value.questionSelections || value.questions || []).map((item) => typeof item === "string" ? item : item.questionId),
  questionPoints: Object.fromEntries((value.questionSelections || []).filter((item) => typeof item !== "string").map((item) => [item.questionId, item.points])),
  opensAt: value.startDate || value.opensAt,
  dueAt: value.dueDate || value.dueAt,
  allowLateSubmissions: value.allowLateSubmissions === true,
  ...(status ? { status } : {}),
});

export const workspaceMutations = {
  enabled: IS_AWS_MODE,
  listClassrooms: () => data(apiClient.get("/api/v1/classrooms")),
  getClassroom: (id) => data(apiClient.get(`/api/v1/classrooms/${pathId(id)}`)),
  createClassroom: (value) => data(apiClient.post("/api/v1/classrooms", value)),
  updateClassroom: (id, value) => data(apiClient.patch(`/api/v1/classrooms/${pathId(id)}`, value)),
  updateParentConnection: (id, status) => data(apiClient.patch(`/api/v1/parent/connections/${pathId(id)}`, { status })),
  removeClassroomMember: (classroomId, studentSub) => data(apiClient.delete(`/api/v1/classrooms/${pathId(classroomId)}/members/${pathId(studentSub)}`)),
  joinClassroom: (inviteCode) => data(apiClient.post("/api/v1/classrooms/join", { inviteCode: String(inviteCode || "").trim().toUpperCase() })),
  listQuestions: ({ includeArchived = true, scope, grade, subject, search, limit, cursor } = {}) => {
    const params = new URLSearchParams();
    if (includeArchived) params.set("includeArchived", "true");
    for (const [key, value] of Object.entries({ scope, grade, subject, search, limit, cursor })) if (value) params.set(key, value);
    return data(apiClient.get(`/api/v1/questions${params.size ? `?${params}` : ""}`));
  },
  createQuestion: (value) => data(apiClient.post("/api/v1/questions", questionPayload(value))),
  updateQuestion: (id, value) => data(apiClient.patch(`/api/v1/questions/${pathId(id)}`, questionPayload({ ...value, scope: undefined }))),
  archiveQuestion: (id, archived) => data(apiClient.patch(`/api/v1/questions/${pathId(id)}`, { status: archived ? "archived" : "active" })),
  reviewQuestion: (id, decision) => data(apiClient.post(`/api/v1/questions/${pathId(id)}/${decision}`, {})),
  listAssignments: () => data(apiClient.get("/api/v1/assignments")),
  createAssignment: (value) => data(apiClient.post("/api/v1/assignments", assignmentPayload(value, "draft"))),
  updateAssignment: (id, value) => data(apiClient.patch(`/api/v1/assignments/${pathId(id)}`, assignmentPayload(value))),
  publishAssignment: (id) => data(apiClient.patch(`/api/v1/assignments/${pathId(id)}`, { status: "published" })),
  archiveAssignment: (id) => data(apiClient.patch(`/api/v1/assignments/${pathId(id)}`, { status: "archived" })),
  setAssignmentStatus: (id, status) => data(apiClient.patch(`/api/v1/assignments/${pathId(id)}`, { status })),
  getAssignmentSubmissions: (id) => data(apiClient.get(`/api/v1/assignments/${pathId(id)}/submissions`)),
  getStudentSubmission: (assignmentId, studentSub) => data(apiClient.get(`/api/v1/assignments/${pathId(assignmentId)}/submissions/${pathId(studentSub)}`)),
  getSubmissionHistory: (assignmentId, studentSub) => data(apiClient.get(`/api/v1/assignments/${pathId(assignmentId)}/submissions/${pathId(studentSub)}/history`)),
  saveAssignmentDraft: async (assignmentId, answers = {}, studentSub, allowExistingDraftRecovery = false) => {
    const draftPath = `/api/v1/assignments/${pathId(assignmentId)}/submissions/draft`;
    const saveDraft = () => data(apiClient.put(draftPath, { answers }));
    try { return await saveDraft(); }
    catch (error) {
      if (Number(error?.status) !== 409 || !studentSub || !allowExistingDraftRecovery) throw error;
      let existing;
      try { existing = await data(apiClient.get(`/api/v1/assignments/${pathId(assignmentId)}/submissions/${pathId(studentSub)}`)); }
      catch (recoveryError) {
        if (Number(recoveryError?.status) === 404) return saveDraft();
        if ([400, 403, 409].includes(Number(recoveryError?.status))) throw recoveryError;
        throw error;
      }
      if (["draft", "in_progress"].includes(existing?.status)) return existing;
      throw error;
    }
  },
  submitAssignment: (assignmentId, answers) => data(apiClient.post(`/api/v1/assignments/${pathId(assignmentId)}/submissions`, { answers })),
  gradeAssignment: (assignmentId, studentSub, grades, feedback) => {
    const questionGrades = Object.fromEntries(Object.entries(grades || {}).map(([questionId, grade]) => [questionId, { score: grade.score, feedback: String(grade.feedback || "") }]));
    const earned = Object.values(questionGrades).reduce((sum, grade) => sum + Number(grade.score || 0), 0);
    return data(apiClient.patch(`/api/v1/assignments/${pathId(assignmentId)}/submissions/${pathId(studentSub)}/grade`, { questionGrades, ...(Object.keys(questionGrades).length ? { earned } : {}), feedback: String(feedback || "") }));
  },
  submitQuiz: (quizId, answers, idempotencyKey = globalThis.crypto?.randomUUID?.() || `quiz-${Date.now()}-${Math.random().toString(36).slice(2)}`) => data(apiClient.post("/api/v1/quizzes/attempts", { quizId, answers, idempotencyKey })),
  getTeacherAnalytics: () => data(apiClient.get("/api/v1/analytics/overview")),
  getClassroomAnalytics: (classroomId) => data(apiClient.get(`/api/v1/analytics/classrooms/${pathId(classroomId)}`)),
  completeLesson: (lessonId) => data(apiClient.put(`/api/v1/learning/progress/${pathId(lessonId)}`, { completed: true })),
  checkLesson: (lessonId, selected) => data(apiClient.post(`/api/v1/learning/lessons/${pathId(lessonId)}/check`, { selected })),
  checkPracticeQuestion: (questionId, selected) => data(apiClient.post(`/api/v1/learning/practice-questions/${pathId(questionId)}/check`, { selected })),
  checkCodeExercise: (value) => data(apiClient.post("/api/v1/learning/practice-exercises/check", value)),
  completePractice: (value) => data(apiClient.post("/api/v1/learning/practice-completions", typeof value === "string" ? { exerciseId: value } : value)),
  requestParentConnection: (studentId) => data(apiClient.post("/api/v1/parent/connections/request", { studentId })),
  respondToParentConnection: async (connectionId, status) => {
    if (!["approved", "rejected"].includes(status)) throw new TypeError("A Parent connection must be approved or rejected.");
    return data(apiClient.post(`/api/v1/parent/connections/${pathId(connectionId)}/${status === "approved" ? "approve" : "reject"}`, {}));
  },
  createRegistrationCode: ({ role = "Teacher", expiresAt, maxUses = 1, label }) => data(apiClient.post("/api/v1/registration-codes", { role, expiresAt, maxUses, label })),
  revokeRegistrationCode: (code) => data(apiClient.post(`/api/v1/registration-codes/${pathId(code)}/revoke`, {})),
  deleteRegistrationCode: (code) => data(apiClient.delete(`/api/v1/registration-codes/${pathId(code)}`)),
  deleteActivity: (activityId) => data(apiClient.delete(`/api/v1/learning/history/${pathId(activityId)}`)),
  redeemRegistrationCode: (code) => data(apiClient.post("/api/v1/registration-codes/redeem", { code: String(code || "").trim().toUpperCase() })),
  submitFeedback: (value) => data(apiClient.post("/api/v1/feedback", value)),
  listFeedback: () => data(apiClient.get("/api/v1/feedback")),
  updateFeedback: (id, value) => data(apiClient.patch(`/api/v1/feedback/${pathId(id)}`, value)),
  listAdminAudit: () => data(apiClient.get("/api/v1/admin/audit")),
  createGoal: (value) => data(apiClient.post("/api/v1/goals", value)),
  updateGoal: (id, value) => data(apiClient.patch(`/api/v1/goals/${pathId(id)}`, value)),
  deleteGoal: (id) => data(apiClient.delete(`/api/v1/goals/${pathId(id)}`)),
  updateAccount: (sub, value) => data(apiClient.patch(`/api/v1/admin/accounts/${pathId(sub)}`, value)),
  banAccount: (sub) => data(apiClient.post(`/api/v1/admin/accounts/${pathId(sub)}/ban`, {})),
  unbanAccount: (sub) => data(apiClient.post(`/api/v1/admin/accounts/${pathId(sub)}/unban`, {})),
  deleteAccount: (sub) => data(apiClient.delete(`/api/v1/admin/accounts/${pathId(sub)}`)),
  updateMyProfile: (value) => data(apiClient.patch("/api/v1/users/me", value)),
};
