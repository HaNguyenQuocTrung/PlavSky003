import { getStoredAccounts } from "./authDomain";
import { getClassrooms, isStudentAssignmentMember } from "./classroomDomain";
import { getAssignments, getAssignmentSubmissions, createQuestionId } from "./assessmentDomain";

export const getParentStudentConnections = (state) =>
  Array.isArray(state.parentStudentConnections)
    ? state.parentStudentConnections
    : [];

export const parentConnectionTransitions = {
  pending: ["approved", "rejected", "disconnected"],
  approved: ["disconnected"],
  rejected: ["pending"],
  disconnected: ["pending"],
};

export function isApprovedParentConnection(state, parentEmail, studentEmail) {
  return getParentStudentConnections(state).some(
    (connection) =>
      connection.parentEmail === parentEmail &&
      connection.studentEmail === studentEmail &&
      connection.status === "approved",
  );
}

export const getParentGoals = (state) =>
  Array.isArray(state.parentGoals) ? state.parentGoals : [];

export function createParentConnectionRequest(state, parentProfile, learnerEmail) {
  const parentEmail = parentProfile?.email?.trim().toLowerCase();
  const studentEmail = learnerEmail?.trim().toLowerCase();
  if (!parentEmail || !studentEmail || parentEmail === studentEmail) return null;
  const accounts = getStoredAccounts(state);
  const student = accounts.find(
    (account) => account.role === "Student" && account.email === studentEmail,
  );
  const existing = getParentStudentConnections(state).find(
    (connection) => connection.parentEmail === parentEmail && connection.studentEmail === studentEmail,
  );
  if (existing?.status === "pending" || existing?.status === "approved") return existing;
  const requestedAt = new Date().toISOString();
  return {
    id: `${parentEmail}:${studentEmail}`,
    parentEmail,
    studentEmail,
    studentId: student?.profile?.studentId || "",
    studentFirstName: student?.profile?.name?.trim().split(/\s+/)[0] || "Student",
    status: "pending",
    requestedAt,
    statusHistory: [
      ...(Array.isArray(existing?.statusHistory) ? existing.statusHistory : []),
      { fromStatus: existing?.status || null, status: "pending", changedAt: requestedAt, changedBy: parentEmail },
    ],
  };
}

export function createParentActions({ state, setState, persistenceStatus }) {
  const requestParentConnection = (studentId) => {
    if ((state.profile.role || "Student") !== "Parent")
      return { error: "Only Parent accounts can submit connection requests." };
    const normalizedId = studentId.trim().toUpperCase();
    if (!/^PPSE\d{6}$/.test(normalizedId))
      return { error: "Enter a valid Student ID in PPSEYYNNNN format." };

    const student = getStoredAccounts(state).find(
      (account) =>
        account.role === "Student" &&
        account.profile.studentId?.toUpperCase() === normalizedId,
    );
    if (!student)
      return { error: "No Student account was found for that Student ID." };

    const parentEmail = state.profile.email.trim().toLowerCase();
    const studentEmail = student.email;
    const connections = getParentStudentConnections(state);
    if (
      connections.some(
        (connection) =>
          connection.studentEmail === studentEmail &&
          connection.status === "approved" &&
          connection.parentEmail !== parentEmail,
      )
    )
      return {
        error: "This Student is already connected to another Parent.",
      };

    const existing = connections.find(
      (connection) =>
        connection.parentEmail === parentEmail &&
        connection.studentEmail === studentEmail,
    );
    if (existing?.status === "pending")
      return { error: "A request to this Student is already pending." };
    if (existing?.status === "approved")
      return { error: "You are already connected to this Student." };

    const requestedAt = new Date().toISOString();
    const request = {
      id: `${parentEmail}:${studentEmail}`,
      parentEmail,
      studentEmail,
      studentId: student.profile.studentId,
      studentFirstName: student.profile.name?.trim().split(/\s+/)[0] || "Student",
      status: "pending",
      requestedAt,
      statusHistory: [
        ...(Array.isArray(existing?.statusHistory) ? existing.statusHistory : []),
        {
          fromStatus: existing?.status || null,
          status: "pending",
          changedAt: requestedAt,
          changedBy: parentEmail,
        },
      ],
    };
    setState((current) => ({
      ...current,
      parentStudentConnections: [
        ...getParentStudentConnections(current).filter(
          (connection) => connection.id !== request.id,
        ),
        request,
      ],
    }));
    return { success: true, requestId: request.id };
  };

  const respondToParentConnection = (requestId, status) => {
    if (
      (state.profile.role || "Student") !== "Student" ||
      !["approved", "rejected"].includes(status)
    )
      return { error: "This connection response is not available." };
    const studentEmail = state.profile.email.trim().toLowerCase();
    const request = getParentStudentConnections(state).find(
      (connection) =>
        connection.id === requestId &&
        connection.studentEmail === studentEmail &&
        connection.status === "pending",
    );
    if (!request) return { error: "This request is no longer pending." };
    if (
      status === "approved" &&
      getParentStudentConnections(state).some(
        (connection) =>
          connection.studentEmail === studentEmail &&
          connection.status === "approved" &&
          connection.parentEmail !== request.parentEmail,
      )
    )
      return { error: "You are already connected to another Parent." };

    const changedAt = new Date().toISOString();
    setState((current) => {
      const currentConnections = getParentStudentConnections(current);
      if (
        !currentConnections.some(
          (connection) =>
            connection.id === requestId &&
            connection.studentEmail === studentEmail &&
            connection.status === "pending",
        ) ||
        (status === "approved" &&
          currentConnections.some(
            (connection) =>
              connection.studentEmail === studentEmail &&
              connection.status === "approved" &&
              connection.parentEmail !== request.parentEmail,
          ))
      )
        return current;
      return {
        ...current,
        parentStudentConnections: currentConnections.map((connection) => {
          if (
            connection.id === requestId &&
            connection.studentEmail === studentEmail &&
            connection.status === "pending"
          )
            return {
              ...connection,
              status,
              statusHistory: [
                ...(Array.isArray(connection.statusHistory)
                  ? connection.statusHistory
                  : []),
                {
                  fromStatus: "pending",
                  status,
                  changedAt,
                  changedBy: studentEmail,
                },
              ],
            };
          if (
            status === "approved" &&
            connection.studentEmail === studentEmail &&
            connection.parentEmail !== request.parentEmail &&
            connection.status === "pending"
          )
            return {
              ...connection,
              status: "rejected",
              statusHistory: [
                ...(Array.isArray(connection.statusHistory)
                  ? connection.statusHistory
                  : []),
                {
                  fromStatus: "pending",
                  status: "rejected",
                  changedAt,
                  changedBy: studentEmail,
                },
              ],
            };
          return connection;
        },
        ),
      };
    });
    return { success: true };
  };

  const removeParentConnection = (connectionId) => {
    const connection = getParentStudentConnections(state).find(
      (item) => item.id === connectionId,
    );
    const email = state.profile.email.trim().toLowerCase();
    if (
      !connection ||
      ![connection.parentEmail, connection.studentEmail].includes(email)
    )
      return { error: "This connection is not available to remove." };

    const disconnectedAt = new Date().toISOString();
    setState((current) => ({
      ...current,
      parentStudentConnections: getParentStudentConnections(current).map(
        (item) =>
          item.id === connectionId
            ? {
                ...item,
                status: "disconnected",
                statusHistory: [
                  ...(Array.isArray(item.statusHistory)
                    ? item.statusHistory
                    : []),
                  {
                    fromStatus: item.status,
                    status: "disconnected",
                    changedAt: disconnectedAt,
                    changedBy: email,
                  },
                ],
              }
            : item,
      ),
    }));
    return { success: true };
  };

  const getParentConnectedStudents = () => {
    if (state.authenticated !== true || state.profile.role !== "Parent")
      return [];
    const parentEmail = state.profile.email.trim().toLowerCase();
    const accounts = getStoredAccounts(state);
    return getParentStudentConnections(state)
      .filter(
        (connection) =>
          connection.parentEmail === parentEmail &&
          connection.status === "approved",
      )
      .map((connection) =>
        accounts.find(
          (account) =>
            account.role === "Student" &&
            account.email === connection.studentEmail,
        ),
      )
      .filter(Boolean)
      .map((student) => ({
        email: student.email,
        name: student.profile.name,
        studentId: student.profile.studentId || "",
      }));
  };

  const getParentStudentOverview = (studentEmail) => {
    if (state.authenticated !== true || state.profile.role !== "Parent")
      return null;
    const parentEmail = state.profile.email.trim().toLowerCase();
    const normalizedStudentEmail = studentEmail?.trim().toLowerCase();
    if (
      !normalizedStudentEmail ||
      !isApprovedParentConnection(
        state,
        parentEmail,
        normalizedStudentEmail,
      )
    )
      return null;
    const student = getStoredAccounts(state).find(
      (account) =>
        account.role === "Student" &&
        account.email === normalizedStudentEmail,
    );
    if (!student) return null;
    const submissions = getAssignmentSubmissions(state).filter(
      (submission) => submission.studentEmail === normalizedStudentEmail,
    );
    const studentAssignments = getAssignments(state)
      .filter(
        (assignment) =>
          ["published", "archived"].includes(assignment.status) &&
          (assignment.status === "published" ||
            submissions.some(
              (submission) =>
                submission.assignmentId === assignment.id &&
                submission.status !== "in_progress",
            )) &&
          isStudentAssignmentMember(
            state,
            assignment,
            normalizedStudentEmail,
          ),
      )
      .map((assignment) => {
        const submission = submissions.find(
          (item) => item.assignmentId === assignment.id,
        );
        return {
          id: assignment.id,
          title: assignment.title,
          className: assignment.className,
          dueDate: assignment.dueDate,
          status: assignment.status,
          allowLateSubmissions: assignment.allowLateSubmissions,
          totalPoints: assignment.totalPoints,
          submissionStatus: submission?.status || "not_started",
          score: submission?.score ?? null,
          feedback: submission?.feedback || "",
          submittedAt: submission?.submittedAt || null,
          manualGrades: submission?.manualGrades || {},
        };
      });
    const progress = student.progress || {};
    const completedLessons = Object.values(progress).reduce(
      (total, lessons) => total + (Array.isArray(lessons) ? lessons.length : 0),
      0,
    );
    return {
      student: {
        email: student.email,
        name: student.profile.name || "Student",
        studentId: student.profile.studentId || "",
      },
      progress,
      xp: Number.isFinite(student.xp) ? student.xp : 0,
      completedLessons,
      quizResults: student.quizResults || {},
      history: Array.isArray(student.history) ? student.history : [],
      assignments: studentAssignments,
    };
  };

  const getParentGoalsForStudent = (studentEmail) => {
    if (state.authenticated !== true || state.profile.role !== "Parent")
      return [];
    const parentEmail = state.profile.email.trim().toLowerCase();
    const normalizedStudentEmail = studentEmail?.trim().toLowerCase();
    if (
      !normalizedStudentEmail ||
      !isApprovedParentConnection(
        state,
        parentEmail,
        normalizedStudentEmail,
      )
    )
      return [];
    const today = new Date().toISOString().slice(0, 10);
    return getParentGoals(state)
      .filter(
        (goal) =>
          goal.parentEmail === parentEmail &&
          goal.studentEmail === normalizedStudentEmail,
      )
      .map((goal) => ({
        ...goal,
        status: goal.progress >= 100
          ? "completed"
          : goal.deadline && goal.deadline < today
            ? "overdue"
            : goal.progress > 0
              ? "in-progress"
              : "not-started",
      }));
  };

  const saveParentGoal = (studentEmail, goal) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Parent" ||
      persistenceStatus !== "ready"
    )
      return { error: "Parent goal storage is unavailable for this account." };
    const parentEmail = state.profile.email.trim().toLowerCase();
    const normalizedStudentEmail = studentEmail?.trim().toLowerCase();
    if (
      !normalizedStudentEmail ||
      !isApprovedParentConnection(
        state,
        parentEmail,
        normalizedStudentEmail,
      )
    )
      return { error: "Goals can be managed only for an approved connected Student." };
    if (
      !goal ||
      typeof goal !== "object" ||
      typeof goal.title !== "string" ||
      !goal.title.trim()
    )
      return { error: "Enter a goal title." };
    if (typeof goal.target !== "string" || !goal.target.trim())
      return { error: "Enter a goal target." };
    const progress = Number(goal.progress);
    if (!Number.isFinite(progress) || progress < 0 || progress > 100)
      return { error: "Goal progress must be between 0 and 100." };
    const deadline = goal.deadline || "";
    if (
      deadline &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) ||
        Number.isNaN(new Date(`${deadline}T00:00:00`).getTime()))
    )
      return { error: "Enter a valid goal deadline." };
    if (deadline && deadline <= new Date().toISOString().slice(0, 10))
      return { error: "Goal deadlines must be in the future." };
    const status =
      progress >= 100
        ? "completed"
        : deadline && deadline < new Date().toISOString().slice(0, 10)
          ? "overdue"
          : progress > 0
            ? "in-progress"
            : "not-started";
    const currentGoals = getParentGoals(state);
    const existing = goal.id
      ? currentGoals.find(
          (item) =>
            item.id === goal.id &&
            item.parentEmail === parentEmail &&
            item.studentEmail === normalizedStudentEmail,
        )
      : null;
    if (goal.id && !existing)
      return { error: "This goal is no longer available to edit." };
    const now = new Date().toISOString();
    const record = {
      id: existing?.id || createQuestionId(),
      parentEmail,
      studentEmail: normalizedStudentEmail,
      title: goal.title.trim(),
      description: String(goal.description || "").trim(),
      target: goal.target.trim(),
      deadline,
      progress,
      status,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    setState((current) => ({
      ...current,
      parentGoals: existing
        ? getParentGoals(current).map((item) =>
            item.id === existing.id ? record : item,
          )
        : [record, ...getParentGoals(current)],
    }));
    return { success: true, goal: record };
  };

  const deleteParentGoal = (studentEmail, goalId) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Parent" ||
      persistenceStatus !== "ready"
    )
      return { error: "Parent goal storage is unavailable for this account." };
    const parentEmail = state.profile.email.trim().toLowerCase();
    const normalizedStudentEmail = studentEmail?.trim().toLowerCase();
    if (
      !normalizedStudentEmail ||
      !isApprovedParentConnection(
        state,
        parentEmail,
        normalizedStudentEmail,
      )
    )
      return { error: "Goals can be managed only for an approved connected Student." };
    const existing = getParentGoals(state).some(
      (goal) =>
        goal.id === goalId &&
        goal.parentEmail === parentEmail &&
        goal.studentEmail === normalizedStudentEmail,
    );
    if (!existing) return { error: "This goal is no longer available to delete." };
    setState((current) => ({
      ...current,
      parentGoals: getParentGoals(current).filter(
        (goal) =>
          !(
            goal.id === goalId &&
            goal.parentEmail === parentEmail &&
            goal.studentEmail === normalizedStudentEmail
          ),
      ),
    }));
    return { success: true };
  };
  return { requestParentConnection, respondToParentConnection, removeParentConnection, getParentConnectedStudents, getParentStudentOverview, getParentGoalsForStudent, saveParentGoal, deleteParentGoal };
}
