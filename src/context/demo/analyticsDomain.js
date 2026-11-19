import { getStoredAccounts } from "./authDomain";
import { getClassrooms } from "./classroomDomain";
import { getAssignments, getAssignmentSubmissions } from "./assessmentDomain";

export function createAnalyticsActions({ state, setState, persistenceStatus }) {
  const getTeacherAnalytics = () => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return null;
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const accounts = getStoredAccounts(state);
    const studentsByEmail = new Map(
      accounts
        .filter((account) => account.role === "Student")
        .map((account) => [account.email, account]),
    );
    const teacherClasses = getClassrooms(state).filter(
      (classroom) => classroom.teacherEmail === teacherEmail,
    );
    const teacherAssignments = getAssignments(state).filter(
      (assignment) => assignment.teacherEmail === teacherEmail,
    );
    const submissions = getAssignmentSubmissions(state);
    const now = Date.now();
    const attentionSince = now - 14 * 24 * 60 * 60 * 1000;

    const classRecords = teacherClasses.map((classroom) => {
      const roster = [
        ...new Set(
          (Array.isArray(classroom.members) ? classroom.members : []).filter(
            (email) => studentsByEmail.has(email),
          ),
        ),
      ];
      const classAssignments = teacherAssignments.filter(
        (assignment) =>
          assignment.classId === classroom.id &&
          (assignment.status === "published" ||
            (assignment.status === "archived" &&
              submissions.some(
                (submission) =>
                  submission.assignmentId === assignment.id &&
                  roster.includes(submission.studentEmail),
              ))),
      );
      const students = roster.map((studentEmail) => {
        const account = studentsByEmail.get(studentEmail);
        const studentSubmissions = submissions.filter(
          (submission) => submission.studentEmail === studentEmail,
        );
        const assignmentRecords = classAssignments.map((assignment) => {
          const submission = studentSubmissions.find(
            (item) => item.assignmentId === assignment.id,
          );
          const dueTime = new Date(assignment.dueDate).getTime();
          const submittedTime = submission?.submittedAt
            ? new Date(submission.submittedAt).getTime()
            : null;
          const status = assignment.status === "archived"
            ? "Archived"
            : submission
            ? submission.status === "graded"
              ? "Graded"
              : submission.status === "submitted"
                ? "Submitted"
                : "In Progress"
            : dueTime < now
              ? assignment.status === "published"
                ? "Overdue"
                : "Archived"
              : assignment.status === "published"
                ? "Not Started"
                : "Archived";
          return {
            id: assignment.id,
            title: assignment.title,
            dueDate: assignment.dueDate,
            totalPoints: assignment.totalPoints,
            assignmentStatus: assignment.status,
            status,
            score: submission?.score ?? null,
            submittedAt: submission?.submittedAt || null,
            late:
              submittedTime !== null &&
              Number.isFinite(dueTime) &&
              submittedTime > dueTime,
            feedback: submission?.feedback || "",
          };
        });
        const progress = account.progress || {};
        const completedLessons = Object.values(progress).reduce(
          (total, lessons) =>
            total + (Array.isArray(lessons) ? lessons.length : 0),
          0,
        );
        const quizResults = Object.entries(account.quizResults || {})
          .filter(
            ([, result]) =>
              Number.isFinite(result.score) &&
              Number.isFinite(result.total) &&
              result.total > 0,
          )
          .map(([quizId, result]) => ({
            quizId,
            score: result.score,
            total: result.total,
            percentage: Math.round((result.score / result.total) * 100),
            date: result.date || null,
          }));
        const quizScoreTotal = quizResults.reduce(
          (total, result) => total + result.score,
          0,
        );
        const quizPointsTotal = quizResults.reduce(
          (total, result) => total + result.total,
          0,
        );
        const history = (Array.isArray(account.history) ? account.history : [])
          .filter((activity) => activity && typeof activity.date === "string")
          .map((activity) => ({
            id: activity.id,
            label: activity.label,
            detail: activity.detail,
            date: activity.date,
          }));
        const datedActivity = history
          .map((activity) => new Date(activity.date).getTime())
          .filter(Number.isFinite);
        const lastActivityAt = datedActivity.length
          ? Math.max(...datedActivity)
          : null;
        const attention = [];
        for (const assignment of assignmentRecords) {
          if (
            classroom.status === "active" &&
            assignment.assignmentStatus === "published" &&
            assignment.status === "Overdue"
          )
            attention.push({
              type: "assignment",
              reason: `No submission recorded for "${assignment.title}", due ${new Date(assignment.dueDate).toLocaleDateString()}.`,
            });
          else if (
            classroom.status === "active" &&
            assignment.assignmentStatus === "published" &&
            assignment.status === "In Progress" &&
            now > new Date(assignment.dueDate).getTime()
          )
            attention.push({
              type: "assignment",
              reason: `"${assignment.title}" is still in progress after its due date.`,
            });
        }
        const averageQuizPercentage =
          quizPointsTotal > 0
            ? Math.round((quizScoreTotal / quizPointsTotal) * 100)
            : null;
        if (
          classroom.status === "active" &&
          quizResults.length >= 2 &&
          averageQuizPercentage <= 50
        )
          attention.push({
            type: "assessment",
            reason: `Average quiz performance is ${averageQuizPercentage}% across ${quizResults.length} recorded quizzes.`,
          });
        if (
          classroom.status === "active" &&
          lastActivityAt !== null &&
          lastActivityAt < attentionSince
        )
          attention.push({
            type: "activity",
            reason: `No recorded learning activity in the last 14 days; latest retained activity was ${new Date(lastActivityAt).toLocaleDateString()}.`,
          });
        return {
          email: account.email,
          name: account.profile.name || "Student",
          studentId: account.profile.studentId || "",
          progress,
          completedLessons,
          xp: Number.isFinite(account.xp) ? account.xp : 0,
          quizResults,
          averageQuizPercentage,
          history,
          lastActivityAt,
          assignments: assignmentRecords,
          attention,
        };
      });
      const expectedSubmissions =
        classAssignments.filter((assignment) => assignment.status === "published")
          .length * students.length;
      const reportableAssignmentIds = new Set(
        classAssignments
          .filter((assignment) => assignment.status === "published")
          .map((assignment) => assignment.id),
      );
      const classSubmissionRecords = submissions.filter((submission) =>
        roster.includes(submission.studentEmail) &&
        reportableAssignmentIds.has(submission.assignmentId),
      );
      const submittedCount = classSubmissionRecords.filter((submission) =>
        ["submitted", "graded"].includes(submission.status),
      ).length;
      const inProgressCount = classSubmissionRecords.filter(
        (submission) => submission.status === "in_progress",
      ).length;
      const gradedCount = classSubmissionRecords.filter(
        (submission) => submission.status === "graded",
      ).length;
      const scores = classSubmissionRecords
        .filter(
          (submission) =>
            submission.status === "graded" &&
            Number.isFinite(submission.score) &&
            Number.isFinite(submission.totalPoints) &&
            submission.totalPoints > 0,
        )
        .map((submission) => ({
          score: submission.score,
          total: submission.totalPoints,
        }));
      const quizResults = students.flatMap((student) => student.quizResults);
      const quizPoints = quizResults.reduce(
        (total, result) => total + result.total,
        0,
      );
      const quizScore = quizResults.reduce(
        (total, result) => total + result.score,
        0,
      );
      return {
        id: classroom.id,
        name: classroom.name,
        subject: classroom.subject,
        gradeLevel: classroom.gradeLevel,
        status: classroom.status,
        studentCount: students.length,
        students,
        assignments: classAssignments.map((assignment) => ({
          id: assignment.id,
          title: assignment.title,
          dueDate: assignment.dueDate,
          totalPoints: assignment.totalPoints,
          status: assignment.status,
        })),
        submissionRate:
          expectedSubmissions > 0
            ? Math.round((submittedCount / expectedSubmissions) * 100)
            : null,
        expectedSubmissions,
        submittedCount,
        inProgressCount,
        gradedCount,
        averageAssignmentPercentage:
          scores.length > 0
            ? Math.round(
                (scores.reduce((total, item) => total + item.score, 0) /
                  scores.reduce((total, item) => total + item.total, 0)) *
                  100,
              )
            : null,
        gradedSubmissionCount: scores.length,
        averageQuizPercentage:
          quizPoints > 0
            ? Math.round((quizScore / quizPoints) * 100)
            : null,
        quizCount: quizResults.length,
        quizScore,
        quizPoints,
      };
    });
    const activeClasses = classRecords.filter(
      (classroom) => classroom.status === "active",
    );
    const attentionStudents = activeClasses.flatMap((classroom) =>
      classroom.students
        .filter((student) => student.attention.length > 0)
        .map((student) => ({
          classId: classroom.id,
          className: classroom.name,
          studentEmail: student.email,
          studentName: student.name,
          reasons: student.attention,
        })),
    );
    return {
      classes: classRecords,
      activeClassCount: activeClasses.length,
      totalStudentEnrollments: new Set(
        activeClasses.flatMap((classroom) =>
          classroom.students.map((student) => student.email),
        ),
      ).size,
      attentionStudents,
    };
  };
  return { getTeacherAnalytics };
}
