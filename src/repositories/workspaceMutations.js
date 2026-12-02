import { IS_AWS_MODE } from "../config/appMode";
import { apiClient } from "../services/apiClient";

const data = async (request) => (await request).data;
const pathId = (value) => encodeURIComponent(String(value));

export const workspaceMutations = {
  enabled: IS_AWS_MODE,
  joinClassroom: (inviteCode) => data(apiClient.post("/api/v1/classrooms/join", { inviteCode: String(inviteCode || "").trim().toUpperCase() })),
  removeClassroomMember: (classroomId, studentSub) => data(apiClient.delete(`/api/v1/classrooms/${pathId(classroomId)}/members/${pathId(studentSub)}`)),
  submitAssignment: (assignmentId, answers) => data(apiClient.post(`/api/v1/assignments/${pathId(assignmentId)}/submissions`, { answers })),
  gradeAssignment: (assignmentId, studentSub, grades, feedback) => {
    const questionGrades = Object.fromEntries(Object.entries(grades || {}).map(([questionId, grade]) => [questionId, grade.score]));
    const earned = Object.values(questionGrades).reduce((sum, score) => sum + score, 0);
    return data(apiClient.patch(`/api/v1/assignments/${pathId(assignmentId)}/submissions/${pathId(studentSub)}/grade`, { questionGrades, earned, feedback: String(feedback || "") }));
  },
  submitQuiz: (quizId, answers) => data(apiClient.post("/api/v1/quizzes/attempts", { quizId, answers })),
  completeLesson: (lessonId) => data(apiClient.put(`/api/v1/learning/progress/${pathId(lessonId)}`, { completed: true })),
  requestParentConnection: (studentId) => data(apiClient.post("/api/v1/parent/connections/request", { studentId })),
  respondToParentConnection: async (connectionId, status) => {
    if (!["approved", "rejected"].includes(status)) throw new TypeError("A Parent connection must be approved or rejected.");
    return data(apiClient.post(`/api/v1/parent/connections/${pathId(connectionId)}/${status === "approved" ? "approve" : "reject"}`, {}));
  },
  createRegistrationCode: ({ role = "Teacher", expiresAt, maxUses = 1, label }) => data(apiClient.post("/api/v1/registration-codes", { role, expiresAt, maxUses, label })),
  revokeRegistrationCode: (code) => data(apiClient.post(`/api/v1/registration-codes/${pathId(code)}/revoke`, {})),
  redeemRegistrationCode: (code) => data(apiClient.post("/api/v1/registration-codes/redeem", { code: String(code || "").trim().toUpperCase() })),
};
