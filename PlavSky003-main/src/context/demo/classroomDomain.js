import { notificationRepository } from "../../repositories/notificationRepository";
import { getStoredAccounts } from "./authDomain";

export const getClassrooms = (state) =>
  Array.isArray(state.classrooms) ? state.classrooms : [];

export function isStudentAssignmentMember(state, assignment, studentEmail) {
  const classroom = getClassrooms(state).find(
    (item) =>
      item.id === assignment.classId &&
      item.teacherEmail === assignment.teacherEmail,
  );
  return Boolean(classroom?.members?.includes(studentEmail));
}

export function createClassroomActions({ state, setState, persistenceStatus }) {
  const createClassroom = ({ name, subject, gradeLevel, description }) => {
    if ((state.profile.role || "Student") !== "Teacher")
      return { error: "Only Teachers can create classes." };
    const details = {
      name: name.trim(),
      subject: subject.trim(),
      gradeLevel: gradeLevel.trim(),
      description: description.trim(),
    };
    if (
      !details.name ||
      !details.subject ||
      !details.gradeLevel ||
      !details.description
    )
      return { error: "Complete every class field before saving." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const classroom = {
      id: `${teacherEmail}:${Date.now()}`,
      teacherEmail,
      ...details,
      status: "active",
      createdAt: new Date().toISOString(),
      members: [],
      joinRequests: [],
      invitations: [],
    };
    setState((current) => ({
      ...current,
      classrooms: [...getClassrooms(current), classroom],
    }));
    return { success: true };
  };

  const updateClassroom = (classId, { name, subject, gradeLevel, description = "", status = "active" }) => {
    if ((state.profile.role || "Student") !== "Teacher")
      return { error: "Only Teachers can edit classes." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const classroom = getClassrooms(state).find(
      (item) => item.id === classId && item.teacherEmail === teacherEmail,
    );
    if (!classroom) return { error: "This class is not available to edit." };
    const details = {
      name: name.trim(),
      subject: subject.trim(),
      gradeLevel: gradeLevel.trim(),
      description: description.trim(),
    };
    if (!details.name || !details.subject || !details.gradeLevel)
      return { error: "Enter a class name, subject, and grade level before saving." };
    if (!["active", "archived"].includes(status))
      return { error: "Choose a valid classroom status." };
    setState((current) => ({
      ...current,
      classrooms: getClassrooms(current).map((item) =>
        item.id === classId && item.teacherEmail === teacherEmail
          ? { ...item, ...details, status, updatedAt: new Date().toISOString() }
          : item,
      ),
    }));
    return { success: true };
  };

  const archiveClassroom = (classId) => {
    if ((state.profile.role || "Student") !== "Teacher")
      return { error: "Only Teachers can archive classes." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    if (
      !getClassrooms(state).some(
        (item) =>
          item.id === classId &&
          item.teacherEmail === teacherEmail &&
          item.status === "active",
      )
    )
      return { error: "This active class is not available to archive." };
    setState((current) => ({
      ...current,
      classrooms: getClassrooms(current).map((item) =>
        item.id === classId && item.teacherEmail === teacherEmail
          ? { ...item, status: "archived" }
          : item,
      ),
    }));
    return { success: true };
  };

  const inviteStudentToClass = (classId, studentId) => {
    if ((state.profile.role || "Student") !== "Teacher")
      return { error: "Only Teachers can invite Students." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const classroom = getClassrooms(state).find(
      (item) =>
        item.id === classId &&
        item.teacherEmail === teacherEmail &&
        item.status === "active",
    );
    if (!classroom) return { error: "This active class is not available." };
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
    const studentEmail = student.email;
    if (classroom.members.includes(studentEmail))
      return { error: "This Student is already enrolled in the class." };
    if (
      classroom.invitations.some(
        (invite) =>
          invite.studentEmail === studentEmail && invite.status === "pending",
      )
    )
      return { error: "An invitation to this Student is already pending." };
    if (
      classroom.joinRequests.some(
        (request) =>
          request.studentEmail === studentEmail && request.status === "pending",
      )
    )
      return {
        error: "This Student already has a pending request to join the class.",
      };
    const invitation = {
      id: `${classId}:${studentEmail}`,
      studentEmail,
      studentId: student.profile.studentId,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    setState((current) => ({
      ...current,
      classrooms: getClassrooms(current).map((item) =>
        item.id === classId && item.teacherEmail === teacherEmail
          ? {
              ...item,
              invitations: [
                ...item.invitations.filter(
                  (invite) => invite.studentEmail !== studentEmail,
                ),
                invitation,
              ],
            }
          : item,
      ),
    }));
    notificationRepository.createNotification({
      userId: studentEmail,
      role: "Student",
      type: "classroom_invitation",
      title: { en: "New classroom invitation", vi: "Lời mời tham gia lớp học mới" },
      body: {
        en: `${state.profile.name || teacherEmail} invited you to join ${classroom.name}.`,
        vi: `${state.profile.name || teacherEmail} đã mời bạn tham gia lớp ${classroom.name}.`,
      },
      route: "/classrooms",
      action: "view-classroom-invitation",
      entityId: classId,
      targetId: classId,
      focusId: invitation.id,
    }).catch(() => {});
    return { success: true };
  };

  const requestClassroomMembership = (classId) => {
    if ((state.profile.role || "Student") !== "Student")
      return { error: "Only Students can request to join classes." };
    const studentEmail = state.profile.email.trim().toLowerCase();
    const classroom = getClassrooms(state).find(
      (item) => item.id === classId && item.status === "active",
    );
    if (!classroom) return { error: "This active class is not available." };
    if (classroom.members.includes(studentEmail))
      return { error: "You are already enrolled in this class." };
    if (
      classroom.invitations.some(
        (invite) =>
          invite.studentEmail === studentEmail && invite.status === "pending",
      )
    )
      return {
        error: "You have a pending invitation. Respond to it instead.",
      };
    const existing = classroom.joinRequests.find(
      (request) => request.studentEmail === studentEmail,
    );
    if (existing?.status === "pending")
      return { error: "Your request to join this class is already pending." };
    const request = {
      id: `${classId}:${studentEmail}`,
      studentEmail,
      studentId: state.profile.studentId,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    setState((current) => ({
      ...current,
      classrooms: getClassrooms(current).map((item) =>
        item.id === classId && item.status === "active"
          ? {
              ...item,
              joinRequests: [
                ...item.joinRequests.filter(
                  (entry) => entry.studentEmail !== studentEmail,
                ),
                request,
              ],
            }
          : item,
      ),
    }));
    return { success: true };
  };

  const respondToClassJoinRequest = (classId, requestId, status) => {
    if (
      (state.profile.role || "Student") !== "Teacher" ||
      !["approved", "rejected"].includes(status)
    )
      return { error: "This join request response is not available." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const classroom = getClassrooms(state).find(
      (item) =>
        item.id === classId &&
        item.teacherEmail === teacherEmail &&
        item.status === "active",
    );
    const request = classroom?.joinRequests.find(
      (entry) => entry.id === requestId && entry.status === "pending",
    );
    if (!request) return { error: "This join request is no longer pending." };
    setState((current) => ({
      ...current,
      classrooms: getClassrooms(current).map((item) => {
        if (item.id !== classId || item.teacherEmail !== teacherEmail)
          return item;
        const alreadyMember = item.members.includes(request.studentEmail);
        const finalStatus = status === "approved" && !alreadyMember
          ? "approved"
          : status === "approved"
            ? "rejected"
            : status;
        return {
          ...item,
          members:
            finalStatus === "approved" && !alreadyMember
              ? [...item.members, request.studentEmail]
              : item.members,
          joinRequests: item.joinRequests.map((entry) =>
            entry.id === requestId
              ? { ...entry, status: finalStatus }
              : entry,
          ),
          invitations: item.invitations.map((invite) =>
            status === "approved" &&
            invite.studentEmail === request.studentEmail &&
            invite.status === "pending"
              ? { ...invite, status: "declined" }
              : invite,
          ),
        };
      }),
    }));
    return { success: true };
  };

  const respondToClassInvitation = (classId, invitationId, accept) => {
    if ((state.profile.role || "Student") !== "Student")
      return { error: "Only Students can respond to class invitations." };
    const studentEmail = state.profile.email.trim().toLowerCase();
    const classroom = getClassrooms(state).find(
      (item) => item.id === classId && item.status === "active",
    );
    const invitation = classroom?.invitations.find(
      (entry) =>
        entry.id === invitationId &&
        entry.studentEmail === studentEmail &&
        entry.status === "pending",
    );
    if (!invitation)
      return { error: "This invitation is no longer available." };
    setState((current) => ({
      ...current,
      classrooms: getClassrooms(current).map((item) => {
        if (item.id !== classId) return item;
        const alreadyMember = item.members.includes(studentEmail);
        const joined = accept && !alreadyMember;
        return {
          ...item,
          members: joined ? [...item.members, studentEmail] : item.members,
          invitations: item.invitations.map((entry) =>
            entry.id === invitationId &&
            entry.studentEmail === studentEmail &&
            entry.status === "pending"
              ? { ...entry, status: accept ? "accepted" : "declined" }
              : entry,
          ),
          joinRequests: joined
            ? item.joinRequests.map((request) =>
                request.studentEmail === studentEmail &&
                request.status === "pending"
                  ? { ...request, status: "approved" }
                  : request,
              )
            : item.joinRequests,
        };
      }),
    }));
    return { success: true };
  };
  return { createClassroom, updateClassroom, archiveClassroom, inviteStudentToClass, requestClassroomMembership, respondToClassJoinRequest, respondToClassInvitation };
}
