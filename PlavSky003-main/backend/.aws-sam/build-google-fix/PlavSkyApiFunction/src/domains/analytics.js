import { GetCommand, QueryCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { requireRole } from "../lib/auth.js";
import { successResponse } from "../lib/response.js";
import { fail, recordsTable } from "./shared.js";

const accountsTable = () => process.env.ACCOUNTS_TABLE ?? "PlavSkyAccounts";
const queryClassroom = (client, classroomId, prefix) => client.send(new QueryCommand({
  TableName: recordsTable(), IndexName: "ClassroomRecordsIndex",
  KeyConditionExpression: "classroomPK = :pk AND begins_with(classroomSK, :prefix)",
  ExpressionAttributeValues: { ":pk": `CLASSROOM#${classroomId}`, ":prefix": prefix },
}));
const queryUser = (client, sub, prefix) => client.send(new QueryCommand({
  TableName: recordsTable(), IndexName: "UserRecordsIndex",
  KeyConditionExpression: "userPK = :pk AND begins_with(userSK, :prefix)",
  ExpressionAttributeValues: { ":pk": `USER#${sub}`, ":prefix": prefix }, ScanIndexForward: false,
}));

async function classroomAnalytics(documentClient, classroom) {
  const [memberResult, assignmentResult] = await Promise.all([
    queryClassroom(documentClient, classroom.id, "MEMBER#"),
    queryClassroom(documentClient, classroom.id, "ASSIGNMENT#"),
  ]);
  const assignments = (assignmentResult.Items ?? []).filter((item) => ["published", "archived", "closed"].includes(item.status));
  const students = await Promise.all((memberResult.Items ?? []).map(async (member) => {
    const sub = member.studentSub;
    const [profileResult, progressResult, goalResult, submissionResult, quizResult, activityResult] = await Promise.all([
      documentClient.send(new GetCommand({ TableName: accountsTable(), Key: { PK: `ACCOUNT#${sub}`, SK: "PROFILE" } })),
      queryUser(documentClient, sub, "PROGRESS#"),
      documentClient.send(new QueryCommand({ TableName: recordsTable(), KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)", ExpressionAttributeValues: { ":pk": `STUDENT#${sub}`, ":prefix": "GOAL#" } })),
      queryUser(documentClient, sub, "SUBMISSION#"),
      queryUser(documentClient, sub, "QUIZATTEMPT#"),
      queryUser(documentClient, sub, "ACTIVITY#"),
    ]);
    const profile = profileResult.Item ?? {};
    const progress = {};
    for (const item of progressResult.Items ?? []) if (item.completed && item.pathId && item.lessonId) {
      progress[item.pathId] ||= [];
      progress[item.pathId].push(item.lessonId);
    }
    const quizResults = (quizResult.Items ?? []).map((attempt) => ({
      quizId: attempt.quizId, score: attempt.grade?.earned ?? 0, total: attempt.grade?.possible ?? 0,
      percentage: attempt.grade?.possible ? Math.round((attempt.grade.earned / attempt.grade.possible) * 100) : null,
      date: attempt.createdAt, attemptId: attempt.id,
    })).filter((item) => item.total > 0);
    const submissions = submissionResult.Items ?? [];
    const assignmentRecords = assignments.map((assignment) => {
      const submission = submissions.find((item) => item.assignmentId === assignment.id);
      const due = assignment.dueAt ? Date.parse(assignment.dueAt) : NaN;
      const status = assignment.status !== "published" ? "Archived" : submission
        ? submission.status === "graded" ? "Graded" : submission.status === "submitted" ? "Submitted" : "In Progress"
        : Number.isFinite(due) && due < Date.now() ? "Overdue" : "Not Started";
      return {
        id: assignment.id, title: assignment.title, dueDate: assignment.dueAt || null,
        totalPoints: assignment.totalPoints ?? 0, assignmentStatus: assignment.status, status,
        score: submission?.grade?.earned ?? (submission?.status === "graded" ? submission?.autoGrade?.earned : null) ?? null,
        submittedAt: submission?.submittedAt || null,
        late: Boolean(submission?.submittedAt && Number.isFinite(due) && Date.parse(submission.submittedAt) > due),
        feedback: submission?.grade?.feedback || "",
      };
    });
    const completedLessons = Object.values(progress).reduce((sum, items) => sum + items.length, 0);
    const quizScore = quizResults.reduce((sum, item) => sum + item.score, 0);
    const quizPoints = quizResults.reduce((sum, item) => sum + item.total, 0);
    const history = (activityResult.Items ?? []).map((item) => ({
      id: item.activityId || item.SK, label: item.type === "QUIZ_COMPLETED" ? "Quiz completed" : item.type === "LESSON_COMPLETED" ? "Lesson completed" : item.type || "Learning activity",
      detail: item.quizTitle || item.lessonTitle || item.lessonId || (item.score !== undefined ? `Scored ${item.score}/${item.total}` : ""), date: item.createdAt,
    })).filter((item) => item.date);
    const attention = assignmentRecords.filter((item) => item.status === "Overdue").map((item) => ({ type: "assignment", reason: `No submission recorded for "${item.title}"${item.dueDate ? `, due ${new Date(item.dueDate).toLocaleDateString()}` : ""}.` }));
    const latestActivity = history.map((item) => Date.parse(item.date)).filter(Number.isFinite).sort((a, b) => b - a)[0];
    if (latestActivity && latestActivity < Date.now() - 14 * 24 * 60 * 60 * 1000) attention.push({ type: "activity", reason: `No recorded learning activity in the last 14 days; latest retained activity was ${new Date(latestActivity).toLocaleDateString()}.` });
    if (quizResults.length >= 2 && quizPoints > 0 && Math.round((quizScore / quizPoints) * 100) <= 50) attention.push({ type: "assessment", reason: `Average quiz performance is ${Math.round((quizScore / quizPoints) * 100)}% across ${quizResults.length} recorded quizzes.` });
    return {
      email: profile.email || sub, studentSub: sub, name: profile.displayName || member.studentName || "Student",
      studentId: profile.studentId || "", progress, completedLessons, xp: profile.xp ?? 0,
      quizResults, averageQuizPercentage: quizPoints ? Math.round((quizScore / quizPoints) * 100) : null,
      history, lastActivityAt: history.length ? history.map((item) => Date.parse(item.date)).filter(Number.isFinite).sort((a, b) => b - a)[0] : null,
      assignments: assignmentRecords, attention, goals: (goalResult.Items ?? []).length,
    };
  }));
  const expectedSubmissions = assignments.filter((item) => item.status === "published").length * students.length;
  const reportableIds = new Set(assignments.filter((item) => item.status === "published").map((item) => item.id));
  const studentSubs = new Set(students.map((item) => item.studentSub));
  const submissionRecords = (await Promise.all(students.map((student) => queryUser(documentClient, student.studentSub, "SUBMISSION#")))).flatMap((result) => result.Items ?? []).filter((item) => reportableIds.has(item.assignmentId) && studentSubs.has(item.studentSub));
  const submittedCount = submissionRecords.filter((item) => ["submitted", "graded"].includes(item.status)).length;
  const inProgressCount = submissionRecords.filter((item) => item.status === "in_progress").length;
  const graded = submissionRecords.filter((item) => item.status === "graded" && Number.isFinite(item.grade?.earned) && item.grade?.possible > 0);
  const earned = graded.reduce((sum, item) => sum + item.grade.earned, 0);
  const possible = graded.reduce((sum, item) => sum + item.grade.possible, 0);
  const quizzes = students.flatMap((student) => student.quizResults);
  const quizPoints = quizzes.reduce((sum, item) => sum + item.total, 0);
  const quizScore = quizzes.reduce((sum, item) => sum + item.score, 0);
  return {
    id: classroom.id, name: classroom.name, subject: classroom.subject || "", gradeLevel: classroom.gradeLevel || "", status: classroom.status,
    studentCount: students.length, students,
    assignments: assignments.map((item) => ({ id: item.id, title: item.title, dueDate: item.dueAt || null, totalPoints: item.totalPoints ?? 0, status: item.status === "closed" ? "archived" : item.status })),
    submissionRate: expectedSubmissions ? Math.round((submittedCount / expectedSubmissions) * 100) : null,
    expectedSubmissions, submittedCount, inProgressCount, gradedCount: graded.length,
    averageAssignmentPercentage: possible ? Math.round((earned / possible) * 100) : null,
    gradedSubmissionCount: graded.length,
    averageQuizPercentage: quizPoints ? Math.round((quizScore / quizPoints) * 100) : null,
    quizCount: quizzes.length, quizScore, quizPoints,
  };
}

export async function handleAnalyticsRoute({ method, path, claims, account, documentClient }) {
  if (!path?.startsWith("/api/v1/analytics/")) return null;
  try {
    requireRole(account, ["Teacher", "Admin"]);
    if (path === "/api/v1/analytics/overview" && method === "GET") {
      const result = account.role === "Admin"
        ? await documentClient.send(new ScanCommand({ TableName: recordsTable(), FilterExpression: "entityType = :type", ExpressionAttributeValues: { ":type": "CLASSROOM" } }))
        : await queryUser(documentClient, claims.sub, "CLASSROOM#");
      const classrooms = (result.Items ?? []).filter((item) => item.entityType === "CLASSROOM" || item.id).map((item) => ({ ...item, id: item.id ?? item.classroomId, name: item.name ?? item.classroomName, ownerSub: item.ownerSub ?? claims.sub }));
      const summaries = await Promise.all(classrooms.filter((item) => item.id).map((item) => classroomAnalytics(documentClient, item)));
      const active = summaries.filter((item) => item.status === "active");
      const attentionStudents = active.flatMap((classroom) => classroom.students.filter((student) => student.attention.length).map((student) => ({ classId: classroom.id, className: classroom.name, studentEmail: student.email, studentName: student.name, reasons: student.attention })));
      return successResponse({ classes: summaries, activeClassCount: active.length, totalStudentEnrollments: new Set(active.flatMap((item) => item.students.map((student) => student.studentSub))).size, attentionStudents });
    }
    const match = path.match(/^\/api\/v1\/analytics\/classrooms\/([^/]+)$/);
    if (match && method === "GET") {
      const id = decodeURIComponent(match[1]);
      const result = await documentClient.send(new GetCommand({ TableName: recordsTable(), Key: { PK: `CLASSROOM#${id}`, SK: "META" }, ConsistentRead: true }));
      const classroom = result.Item;
      if (!classroom) return fail("NOT_FOUND", "Classroom not found.", 404);
      if (account.role !== "Admin" && classroom.ownerSub !== claims.sub) return fail("FORBIDDEN", "Only the owning Teacher or an Admin can view classroom analytics.", 403);
      return successResponse(await classroomAnalytics(documentClient, classroom));
    }
    return null;
  } catch (error) {
    if (error?.statusCode) return fail(error.code ?? "FORBIDDEN", error.message, error.statusCode);
    throw error;
  }
}
