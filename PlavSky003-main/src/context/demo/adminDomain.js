import { getAccountRegistry, getTeacherRegistrationCodes, isAuthenticatedAdmin } from "./authDomain";
import { getClassrooms } from "./classroomDomain";
import { getParentStudentConnections, parentConnectionTransitions } from "./parentDomain";
import { getAssignments } from "./assessmentDomain";

const appendAdminActivity = (current, actor, activity) => ({
  ...current,
  adminActivity: [
    {
      id:
        globalThis.crypto?.randomUUID?.() ||
        `admin-action-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      ...activity,
      actorEmail: actor.email,
      actorName: actor.name || actor.email,
      timestamp: new Date().toISOString(),
    },
    ...(Array.isArray(current.adminActivity) ? current.adminActivity : []),
  ].slice(0, 500),
});

export function createAdminActions({ state, setState, persistenceStatus }) {
  const setAdminAccountStatus = (email, status) => {
    if (!isAuthenticatedAdmin(state))
      return { error: "Only an authenticated Admin can manage accounts." };
    if (!["active", "suspended"].includes(status))
      return { error: "Choose a valid account status." };
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const accounts = getAccountRegistry(state);
    const target = accounts.find((item) => item.email === normalizedEmail);
    if (!target) return { error: "This account is unavailable." };
    const actorEmail = state.profile.email.trim().toLowerCase();
    if (target.email === actorEmail)
      return { error: "You cannot change the status of your current Admin account." };
    if (
      status === "suspended" &&
      target.role === "Admin" &&
      target.status !== "suspended" &&
      accounts.filter(
        (account) => account.role === "Admin" && account.status !== "suspended",
      ).length <= 1
    )
      return { error: "The last active Admin account cannot be suspended." };
    if ((target.status || "active") === status)
      return { error: `This account is already ${status}.` };
    const actor = {
      email: actorEmail,
      name: state.profile.name,
    };
    setState((current) =>
      appendAdminActivity(
        {
          ...current,
          accounts: getAccountRegistry(current).map((account) =>
            account.email === normalizedEmail
              ? { ...account, status }
              : account,
          ),
        },
        actor,
        {
          action: status === "suspended" ? "account_suspended" : "account_reactivated",
          recordType: "account",
          recordId: normalizedEmail,
          summary: `${status === "suspended" ? "Suspended" : "Reactivated"} ${normalizedEmail}`,
        },
      ),
    );
    return { success: true };
  };

  const setAdminClassroomStatus = (classId, status) => {
    if (!isAuthenticatedAdmin(state))
      return { error: "Only an authenticated Admin can manage classrooms." };
    if (!["active", "archived"].includes(status))
      return { error: "Choose a valid classroom status." };
    const classroom = getClassrooms(state).find((item) => item.id === classId);
    if (!classroom) return { error: "This classroom is unavailable." };
    if (classroom.status === status)
      return { error: `This classroom is already ${status}.` };
    const actor = {
      email: state.profile.email.trim().toLowerCase(),
      name: state.profile.name,
    };
    setState((current) =>
      appendAdminActivity(
        {
          ...current,
          classrooms: getClassrooms(current).map((item) =>
            item.id === classId
              ? {
                  ...item,
                  status,
                  adminStatusUpdatedAt: new Date().toISOString(),
                }
              : item,
          ),
        },
        actor,
        {
          action: status === "archived" ? "classroom_archived" : "classroom_restored",
          recordType: "classroom",
          recordId: classId,
          summary: `${status === "archived" ? "Archived" : "Restored"} classroom ${classroom.name}`,
        },
      ),
    );
    return { success: true };
  };

  const setAdminConnectionStatus = (connectionId, status) => {
    if (!isAuthenticatedAdmin(state))
      return { error: "Only an authenticated Admin can manage relationships." };
    if (!["pending", "approved", "rejected", "disconnected"].includes(status))
      return { error: "Choose a valid relationship status." };
    const connection = getParentStudentConnections(state).find(
      (item) => item.id === connectionId,
    );
    if (!connection) return { error: "This relationship is unavailable." };
    if (connection.status === status)
      return { error: `This relationship is already ${status}.` };
    if (!parentConnectionTransitions[connection.status]?.includes(status))
      return {
        error: `A ${connection.status} relationship cannot transition directly to ${status}.`,
      };
    if (
      status === "approved" &&
      getParentStudentConnections(state).some(
        (item) =>
          item.studentEmail === connection.studentEmail &&
          item.parentEmail !== connection.parentEmail &&
          item.status === "approved",
      )
    )
      return { error: "This Student already has another approved Parent connection." };
    const actor = {
      email: state.profile.email.trim().toLowerCase(),
      name: state.profile.name,
    };
    setState((current) => {
      const currentConnections = getParentStudentConnections(current);
      const currentConnection = currentConnections.find(
        (item) => item.id === connectionId,
      );
      if (
        !currentConnection ||
        !parentConnectionTransitions[currentConnection.status]?.includes(status) ||
        (status === "approved" &&
          currentConnections.some(
            (item) =>
              item.studentEmail === currentConnection.studentEmail &&
              item.parentEmail !== currentConnection.parentEmail &&
              item.status === "approved",
          ))
      )
        return current;
      const changedAt = new Date().toISOString();
      const fromStatus = currentConnection.status;
      return appendAdminActivity(
        {
          ...current,
          parentStudentConnections: currentConnections.map((item) =>
            item.id === connectionId
              ? {
                  ...item,
                  status,
                  statusHistory: [
                    ...(Array.isArray(item.statusHistory)
                      ? item.statusHistory
                      : []),
                    {
                      fromStatus,
                      status,
                      changedAt,
                      changedBy: actor.email,
                    },
                  ],
                }
              : item,
          ),
        },
        actor,
        {
          action: "relationship_status_changed",
          recordType: "parent_student_connection",
          recordId: connectionId,
          summary: `Changed relationship ${currentConnection.parentEmail} → ${currentConnection.studentEmail} from ${fromStatus} to ${status}`,
        },
      );
    });
    return { success: true };
  };

  const submitFeedback = ({ category, subject, description, route }) => {
    const categories = [
      "Bug Report",
      "Feature Request",
      "UI/UX Improvement",
      "Content Issue",
      "Other",
    ];
    if (
      !categories.includes(category) ||
      !subject?.trim() ||
      !description?.trim()
    )
      return { error: "Complete the category, subject, and description." };
    if (persistenceStatus !== "ready")
      return { error: "Feedback storage is unavailable. Please try again." };
    const authenticated = state.authenticated === true;
    const email = authenticated ? state.profile.email?.trim().toLowerCase() : "";
    const record = {
      id:
        globalThis.crypto?.randomUUID?.() ||
        `feedback-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      category,
      subject: subject.trim(),
      description: description.trim(),
      route: typeof route === "string" ? route : "/",
      submitter: authenticated
        ? {
            email,
            role: state.profile.role || "Student",
            name: state.profile.name || "",
          }
        : { email: "", role: "Unauthenticated", name: "" },
      submittedAt: new Date().toISOString(),
      status: "New",
      statusHistory: [
        {
          status: "New",
          changedAt: new Date().toISOString(),
          changedBy: "System",
        },
      ],
      internalNotes: [],
    };
    setState((current) => ({
      ...current,
      feedback: [
        record,
        ...(Array.isArray(current.feedback) ? current.feedback : []),
      ],
    }));
    return { success: true, feedbackId: record.id };
  };

  const updateFeedback = (feedbackId, { status, note }) => {
    if (state.authenticated !== true || state.profile.role !== "Admin")
      return { error: "Only an authenticated Admin can manage feedback." };
    const statuses = ["New", "In Review", "Resolved", "Closed"];
    if (status && !statuses.includes(status))
      return { error: "Choose a valid feedback status." };
    if (note?.trim().length > 2000)
      return { error: "Internal notes must be 2,000 characters or fewer." };
    const existing = (Array.isArray(state.feedback) ? state.feedback : []).find(
      (item) => item.id === feedbackId,
    );
    if (!existing) return { error: "This feedback submission is unavailable." };
    const normalizedNote = note?.trim() || "";
    if (!status && !normalizedNote)
      return { error: "Choose a status or enter an internal note." };
    const updatedAt = new Date().toISOString();
    const actor = { email: state.profile.email.trim().toLowerCase(), name: state.profile.name };
    setState((current) => appendAdminActivity({
      ...current,
      feedback: (Array.isArray(current.feedback) ? current.feedback : []).map(
        (item) => {
          if (item.id !== feedbackId) return item;
          const statusChanged = status && status !== item.status;
          return {
            ...item,
            ...(statusChanged ? { status } : {}),
            statusHistory: statusChanged
              ? [
                  ...(Array.isArray(item.statusHistory)
                    ? item.statusHistory
                    : []),
                  {
                    status,
                    changedAt: updatedAt,
                    changedBy: state.profile.email,
                  },
                ]
              : item.statusHistory,
            internalNotes: normalizedNote
              ? [
                  ...(Array.isArray(item.internalNotes)
                    ? item.internalNotes
                    : []),
                  {
                    note: normalizedNote,
                    createdAt: updatedAt,
                    createdBy: state.profile.email,
                  },
                ]
              : item.internalNotes,
          };
        },
      ),
    }, actor, {
      action: "feedback_updated",
      recordType: "feedback",
      recordId: feedbackId,
      summary: `Updated feedback ${feedbackId}${status ? ` to ${status}` : ""}${normalizedNote ? " with an internal note" : ""}`,
    }));
    return { success: true };
  };

  const setAdminAssignmentArchived = (assignmentId, archived) => {
    if (!isAuthenticatedAdmin(state))
      return { error: "Only an authenticated Admin can manage assignments." };
    if (typeof archived !== "boolean")
      return { error: "Choose whether to archive or restore the assignment." };
    const assignment = getAssignments(state).find(
      (item) => item.id === assignmentId,
    );
    if (!assignment) return { error: "This assignment is unavailable." };
    const isArchived = assignment.status === "archived";
    if (isArchived === archived)
      return { error: `This assignment is already ${isArchived ? "archived" : "active"}.` };
    const now = new Date().toISOString();
    const actor = {
      email: state.profile.email.trim().toLowerCase(),
      name: state.profile.name,
    };
    setState((current) =>
      appendAdminActivity(
        {
          ...current,
          assignments: getAssignments(current).map((item) =>
            item.id === assignmentId
              ? archived
                ? {
                    ...item,
                    status: "archived",
                    archivedFromStatus: item.status,
                    archivedAt: now,
                    updatedAt: now,
                  }
                : {
                    ...item,
                    status:
                      item.archivedFromStatus === "published"
                        ? "published"
                        : "draft",
                    archivedFromStatus: null,
                    archivedAt: null,
                    updatedAt: now,
                  }
              : item,
          ),
        },
        actor,
        {
          action: archived ? "assignment_archived" : "assignment_restored",
          recordType: "assignment",
          recordId: assignmentId,
          summary: `${archived ? "Archived" : "Restored"} assignment ${assignment.title}`,
        },
      ),
    );
    return { success: true };
  };
  return { setAdminAccountStatus, setAdminClassroomStatus, setAdminConnectionStatus, submitFeedback, updateFeedback, setAdminAssignmentArchived };
}
