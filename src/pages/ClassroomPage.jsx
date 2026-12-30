import { useEffect, useMemo, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
import { getStoredAccounts, useDemo } from "../context/DemoContext";
import { useUiText } from "../context/SettingsContext";
import { IS_AWS_MODE } from "../config/appMode";

const emptyClassForm = {
  name: "",
  subject: "",
  gradeLevel: "",
  description: "",
  status: "active",
};

function ClassInformation({ classroom }) {
  const t = useUiText();
  return (
    <>
      <div className="classroom-tags">
        <span>{classroom.subject}</span>
        <span>{classroom.gradeLevel}</span>
        <span className={`classroom-state ${classroom.status}`}>
          {t(
            classroom.status,
            { active: "Đang hoạt động", archived: "Đã lưu trữ" }[
              classroom.status
            ] || classroom.status,
          )}
        </span>
      </div>
      <p className="classroom-description">
        {classroom.description ||
          t("No description provided.", "Chưa có mô tả.")}
      </p>
    </>
  );
}

function TeacherClassrooms({ state, context }) {
  const t = useUiText();
  const [form, setForm] = useState(emptyClassForm);
  const [editingId, setEditingId] = useState("");
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [toast, setToast] = useState("");
  const [studentIds, setStudentIds] = useState({});
  const [inviteErrors, setInviteErrors] = useState({});
  const [showArchived, setShowArchived] = useState(false);
  const teacherEmail = state.profile?.email?.trim().toLowerCase() || "";
  const classrooms = (Array.isArray(state.classrooms) ? state.classrooms : [])
    .filter((item) => item && (item.teacherEmail === teacherEmail || item.ownerSub === state.profile?.id))
    .filter((item) => showArchived || item.status === "active");
  const accounts = getStoredAccounts(state);

  const saveClass = async (event) => {
    event.preventDefault();
    const result = await (editingId
      ? context.updateClassroom(editingId, form)
      : context.createClassroom(form));
    if (result.error) {
      setError(result.error);
      return;
    }
    setForm(emptyClassForm);
    setEditingId("");
    setError("");
    const successMessage = editingId
      ? t("Classroom updated successfully.", "Đã cập nhật lớp học thành công.")
      : t("Classroom created successfully.", "Đã tạo lớp học thành công.");
    setConfirmation(successMessage);
    setToast(successMessage);
  };
  const editClass = (classroom) => {
    setEditingId(classroom.id);
    setForm({
      name: classroom.name,
      subject: classroom.subject,
      gradeLevel: classroom.gradeLevel,
      description: classroom.description,
      status: classroom.status || "active",
    });
    setError("");
    setConfirmation("");
    setToast("");
  };
  const archiveClass = async (classroom) => {
    const result = await context.archiveClassroom(classroom.id);
    if (result.error) {
      setToast("");
      setError(result.error);
      return;
    }
    setToast(
      t("Classroom archived successfully.", "Đã lưu trữ lớp học thành công."),
    );
    setConfirmation(
      t("Classroom archived successfully.", "Đã lưu trữ lớp học thành công."),
    );
  };
  const respondToJoinRequest = (classroom, request, status) => {
    const result = context.respondToClassJoinRequest(
      classroom.id,
      request.id,
      status,
    );
    setToast(
      result.error ||
        t(
          status === "approved"
            ? "Student added to the classroom."
            : "Join request rejected.",
          status === "approved"
            ? "Đã thêm học sinh vào lớp."
            : "Đã từ chối yêu cầu tham gia.",
        ),
    );
  };
  const invite = (classroom) => {
    const result = context.inviteStudentToClass(
      classroom.id,
      studentIds[classroom.id] || "",
    );
    setInviteErrors((current) => ({
      ...current,
      [classroom.id]:
        result.error || "Invitation sent. Student acceptance is required.",
    }));
    if (!result.error) {
      setStudentIds((current) => ({ ...current, [classroom.id]: "" }));
      setToast(
        t(
          "Invitation sent. The Student can review and accept it from Notifications or Classroom invitations.",
          "Đã gửi lời mời. Học sinh có thể xem và chấp nhận trong Thông báo hoặc Lời mời lớp học.",
        ),
      );
    } else {
      setToast("");
    }
  };

  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t("TEACHER WORKSPACE", "KHÔNG GIAN GIÁO VIÊN")}
          </span>
          <h1>{t("Classrooms", "Lớp học")}</h1>
          <p>
            {t(
              "Create classes, review join requests, and invite Students.",
              "Tạo lớp, xem yêu cầu tham gia và mời học sinh.",
            )}
          </p>
        </div>
      </div>
      {context.persistenceStatus !== "ready" && (
        <p className="form-error" role="status">
          {context.persistenceError?.message || `${t("Classroom data is", "Dữ liệu lớp học đang ở trạng thái")} ${context.persistenceStatus}.`}
          {context.persistenceStatus === "blocked" && <Button type="button" variant="secondary" onClick={context.retryWorkspaceLoad}>{t("Retry", "Thử lại")}</Button>}
        </p>
      )}
      {toast && (
        <div className="plavsky-action-toast" role="status" aria-live="polite">
          <span>{toast}</span>
          <button
            type="button"
            aria-label={t("Dismiss notification", "Đóng thông báo")}
            onClick={() => setToast("")}
          >
            ×
          </button>
        </div>
      )}
      <Card className="classroom-form-card" id="owned">
        <span className="eyebrow">{t("NEW CLASS", "LỚP MỚI")}</span>
        <h2>{t("Create a class", "Tạo lớp học")}</h2>
        <form className="classroom-form" onSubmit={saveClass}>
          <label>
            {t("Class name", "Tên lớp")}
            <input
              required
              value={form.name}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
            />
          </label>
          <label>
            {t("Subject", "Môn học")}
            <input
              required
              value={form.subject}
              onChange={(event) =>
                setForm({ ...form, subject: event.target.value })
              }
            />
          </label>
          <label>
            {t("Grade level", "Khối lớp")}
            <input
              required
              value={form.gradeLevel}
              onChange={(event) =>
                setForm({ ...form, gradeLevel: event.target.value })
              }
            />
          </label>
          <label className="classroom-form-wide">
            {t("Description", "Mô tả")}
            <textarea
              rows="3"
              value={form.description}
              onChange={(event) =>
                setForm({ ...form, description: event.target.value })
              }
            />
          </label>
          {error && <p className="form-error classroom-form-wide">{error}</p>}
          <div className="classroom-form-actions classroom-form-wide">
            <Button type="submit">{t("Create class", "Tạo lớp")}</Button>
          </div>
        </form>
      </Card>
      {confirmation && (
        <p className="form-success classroom-save-confirmation" role="status">
          {confirmation}
        </p>
      )}

      <div className="classroom-section-heading">
        <h2>{t("Your classes", "Lớp học của bạn")}</h2>
        <Button
          variant="ghost"
          onClick={() => setShowArchived((value) => !value)}
        >
          {showArchived
            ? t("Hide archived", "Ẩn lớp đã lưu trữ")
            : t("Show archived", "Hiện lớp đã lưu trữ")}
        </Button>
      </div>
      <div className="classroom-list">
        {classrooms.length === 0 ? (
          <Card>
            <Empty
              title={
                showArchived
                  ? t("No classes found", "Không tìm thấy lớp học")
                  : t("No active classes", "Chưa có lớp đang hoạt động")
              }
            >
              {showArchived
                ? t(
                    "Classes you create will be listed here.",
                    "Các lớp bạn tạo sẽ được liệt kê tại đây.",
                  )
                : t(
                    "Create a class to begin managing your classroom.",
                    "Tạo lớp học để bắt đầu quản lý lớp.",
                  )}
            </Empty>
            {!showArchived && (
              <Button
                type="button"
                onClick={() => {
                  document
                    .getElementById("owned")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  document
                    .querySelector("#owned input")
                    ?.focus({ preventScroll: true });
                }}
              >
                {t("Create Classroom", "Tạo lớp học")}
              </Button>
            )}
          </Card>
        ) : (
          classrooms.map((classroom) => {
            const requests = classroom.joinRequests;
            return (
              <Card
                className="classroom-card"
                key={classroom.id}
                data-notification-target={classroom.id}
              >
                <div className="classroom-card-heading">
                  <div>
                    <h3>{classroom.name}</h3>
                    <ClassInformation classroom={classroom} />
                  </div>
                  <span>
                  {(classroom.members || []).length} {t("enrolled", "đã tham gia")}
                  </span>
                </div>
                {classroom.inviteCode && classroom.status === "active" && (
                  <div className="classroom-invite-form">
                    <label>{t("Classroom invite code", "Mã mời vào lớp")}</label>
                    <div className="classroom-inline-form">
                      <code>{classroom.inviteCode}</code>
                      <Button type="button" variant="secondary" onClick={async () => {
                        try { await navigator.clipboard.writeText(classroom.inviteCode); setToast(t("Invite code copied.", "Đã sao chép mã mời.")); }
                        catch { setToast(t("Copy is unavailable in this browser.", "Trình duyệt không hỗ trợ sao chép.")); }
                      }}>{t("Copy code", "Sao chép mã")}</Button>
                    </div>
                  </div>
                )}
                <div className="classroom-card-actions">
                  <Button
                    variant="secondary"
                    onClick={() => editClass(classroom)}
                  >
                    {t("Edit", "Chỉnh sửa")}
                  </Button>
                  {classroom.status === "active" && (
                    <Button
                      variant="ghost"
                      onClick={() => archiveClass(classroom)}
                    >
                      {t("Archive", "Lưu trữ")}
                    </Button>
                  )}
                </div>
                {classroom.status === "active" && !IS_AWS_MODE && (
                  <div className="classroom-invite-form">
                    <label htmlFor={`invite-${classroom.id}`}>
                      {t(
                        "Invite a Student by Student ID",
                        "Mời học sinh bằng mã học sinh",
                      )}
                    </label>
                    <div className="classroom-inline-form">
                      <input
                        id={`invite-${classroom.id}`}
                        placeholder="PPSEYYNNNN"
                        value={studentIds[classroom.id] || ""}
                        onChange={(event) =>
                          setStudentIds((current) => ({
                            ...current,
                            [classroom.id]: event.target.value,
                          }))
                        }
                      />
                      <Button
                        disabled={!studentIds[classroom.id]?.trim()}
                        onClick={() => invite(classroom)}
                      >
                        Send invitation
                      </Button>
                    </div>
                    {inviteErrors[classroom.id] && (
                      <p
                        className={
                          inviteErrors[classroom.id].startsWith("Invitation")
                            ? "form-success"
                            : "form-error"
                        }
                      >
                        {inviteErrors[classroom.id]}
                      </p>
                    )}
                  </div>
                )}
                <section className="classroom-subsection" id="class-requests">
                  <h4>Join requests</h4>
                  {requests.length === 0 ? (
                    <p className="muted">No pending join requests.</p>
                  ) : (
                    requests.map((request) => {
                      const student = accounts.find(
                        (account) => account.email === request.studentEmail,
                      );
                      return (
                        <div className="classroom-person-row" key={request.id}>
                          <div>
                            <b>{student?.profile.name || "Student"}</b>
                            <small>
                              {student?.profile.studentId || request.studentId}
                            </small>
                          </div>
                          <span className={`classroom-state ${request.status}`}>
                            {request.status}
                          </span>
                          {request.status === "pending" &&
                            classroom.status === "active" && (
                              <div className="classroom-card-actions">
                                <Button
                                  onClick={() =>
                                    respondToJoinRequest(
                                      classroom,
                                      request,
                                      "approved",
                                    )
                                  }
                                >
                                  Approve
                                </Button>
                                <Button
                                  variant="secondary"
                                  onClick={() =>
                                    respondToJoinRequest(
                                      classroom,
                                      request,
                                      "rejected",
                                    )
                                  }
                                >
                                  Reject
                                </Button>
                              </div>
                            )}
                        </div>
                      );
                    })
                  )}
                </section>
                <section className="classroom-subsection" id="enrolled">
                  <h4>Enrolled Students</h4>
                  {(classroom.members || []).length === 0 ? (
                    <p className="muted">No Students enrolled yet.</p>
                  ) : (
                    classroom.members.map((member) => {
                      const email = typeof member === "string" ? member : member.email || member.studentSub || member.studentId;
                      const student = accounts.find((account) => account.email === email || account.profile?.id === member?.studentSub);
                      const displayName = typeof member === "object" ? member.displayName || member.fullName || member.name : "";
                      return (
                        <div className="classroom-person-row" key={typeof member === "object" ? member.studentSub || email : email}>
                          <div>
                            <b>{displayName || student?.profile?.displayName || student?.profile?.fullName || student?.profile?.name || student?.name || email || "Student"}</b>
                            <small>{email}</small>
                          </div>
                          <span className="classroom-state approved">
                            enrolled
                          </span>
                          <Button type="button" variant="ghost" onClick={async () => {
                            if (!window.confirm(t("Remove this Student from the classroom?", "Xóa học sinh này khỏi lớp học?"))) return;
                            const result = await context.removeClassroomMember(classroom.id, typeof member === "object" ? member.studentSub : email);
                            setToast(result.error || t("Student removed from the classroom.", "Đã xóa học sinh khỏi lớp."));
                          }}>{t("Remove", "Xóa")}</Button>
                        </div>
                      );
                    })
                  )}
                </section>
                <section className="classroom-subsection">
                  <h4>Invitations</h4>
                  {classroom.invitations.length === 0 ? (
                    <p className="muted">No Student invitations.</p>
                  ) : (
                    classroom.invitations.map((invitation) => {
                      const student = accounts.find(
                        (account) => account.email === invitation.studentEmail,
                      );
                      return (
                        <div
                          className="classroom-person-row"
                          key={invitation.id}
                        >
                          <div>
                            <b>{student?.profile.name || "Student"}</b>
                            <small>{invitation.studentId}</small>
                          </div>
                          <span
                            className={`classroom-state ${invitation.status}`}
                          >
                            {invitation.status}
                          </span>
                        </div>
                      );
                    })
                  )}
                </section>
              </Card>
            );
          })
        )}
      </div>
      {editingId && (
        <div
          className="classroom-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setEditingId("");
              setForm(emptyClassForm);
              setError("");
            }
          }}
        >
          <section
            className="classroom-edit-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-classroom-title"
          >
            <div className="classroom-edit-modal-heading">
              <div>
                <span className="eyebrow">
                  {t("CLASSROOM SETTINGS", "CÀI ĐẶT LỚP HỌC")}
                </span>
                <h2 id="edit-classroom-title">
                  {t("Edit classroom", "Chỉnh sửa lớp học")}
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                aria-label={t("Close", "Đóng")}
                onClick={() => {
                  setEditingId("");
                  setForm(emptyClassForm);
                  setError("");
                }}
              >
                ×
              </Button>
            </div>
            <form
              className="classroom-form classroom-modal-form"
              onSubmit={saveClass}
            >
              <div className="classroom-form-body">
                <label>
                  {t("Class name", "Tên lớp")}
                  <input
                    required
                    value={form.name}
                    onChange={(event) =>
                      setForm({ ...form, name: event.target.value })
                    }
                  />
                </label>
                <label>
                  {t("Subject", "Môn học")}
                  <input
                    required
                    value={form.subject}
                    onChange={(event) =>
                      setForm({ ...form, subject: event.target.value })
                    }
                  />
                </label>
                <label>
                  {t("Grade level", "Khối lớp")}
                  <input
                    required
                    value={form.gradeLevel}
                    onChange={(event) =>
                      setForm({ ...form, gradeLevel: event.target.value })
                    }
                  />
                </label>
                <label className="classroom-form-wide">
                  {t("Description", "Mô tả")}
                  <textarea
                    rows="3"
                    value={form.description}
                    onChange={(event) =>
                      setForm({ ...form, description: event.target.value })
                    }
                  />
                </label>
                <label>
                  {t("Classroom status", "Trạng thái lớp")}
                  <select
                    value={form.status}
                    onChange={(event) =>
                      setForm({ ...form, status: event.target.value })
                    }
                  >
                    <option value="active">
                      {t("Active", "Đang hoạt động")}
                    </option>
                    <option value="archived">
                      {t("Archived", "Đã lưu trữ")}
                    </option>
                  </select>
                </label>
                {error && (
                  <p className="form-error classroom-form-wide" role="alert">
                    {error}
                  </p>
                )}
              </div>
              <div className="classroom-form-actions classroom-form-wide editor-modal-footer">
                <Button type="submit">
                  {t("Save changes", "Lưu thay đổi")}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setEditingId("");
                    setForm(emptyClassForm);
                    setError("");
                  }}
                >
                  {t("Cancel", "Hủy")}
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

function StudentClassrooms({ state, context }) {
  const t = useUiText();
  const location = useLocation();
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [errors, setErrors] = useState({});
  const [inviteCode, setInviteCode] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteNotice, setInviteNotice] = useState("");
  const studentEmail = state.profile.email.trim().toLowerCase();
  const allClasses = Array.isArray(state.classrooms) ? state.classrooms.filter((item) => item && typeof item === "object") : [];
  const activeClasses = allClasses.filter(
    (classroom) => classroom.status === "active",
  );
  const subjects = [
    ...new Set(activeClasses.map((item) => item.subject)),
  ].sort();
  const grades = [
    ...new Set(activeClasses.map((item) => item.gradeLevel)),
  ].sort();
  const enrolled = allClasses.filter((classroom) =>
    classroom.members.includes(studentEmail),
  );
  const invitations = activeClasses.flatMap((classroom) =>
    classroom.invitations
      .filter(
        (invite) =>
          invite.studentEmail === studentEmail && invite.status === "pending",
      )
      .map((invitation) => ({ classroom, invitation })),
  );
  useEffect(() => {
    if (location.state?.notificationAction === "view-classroom-invitation") {
      document
        .getElementById("teacher-invitations")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [location.key, location.state?.notificationAction, invitations.length]);
  const accounts = getStoredAccounts(state);
  const available = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeClasses.filter((classroom) => {
      if (classroom.members.includes(studentEmail)) return false;
      if (
        classroom.invitations.some(
          (invite) =>
            invite.studentEmail === studentEmail &&
            ["pending", "accepted"].includes(invite.status),
        )
      )
        return false;
      const request = classroom.joinRequests.find(
        (entry) => entry.studentEmail === studentEmail,
      );
      if (request?.status === "pending") return false;
      if (subjectFilter && classroom.subject !== subjectFilter) return false;
      if (gradeFilter && classroom.gradeLevel !== gradeFilter) return false;
      return (
        !query ||
        [
          classroom.name,
          classroom.subject,
          classroom.gradeLevel,
          classroom.description,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query)
      );
    });
  }, [activeClasses, studentEmail, search, subjectFilter, gradeFilter]);

  const requestMembership = (classId) => {
    const result = context.requestClassroomMembership(classId);
    setErrors((current) => ({ ...current, [classId]: result.error || "" }));
    setNotice(
      result.error
        ? ""
        : t(
            "Join request sent to the Teacher.",
            "Đã gửi yêu cầu tham gia đến giáo viên.",
          ),
    );
  };
  const joinByInviteCode = async (event) => {
    event.preventDefault(); setInviteError(""); setInviteNotice("");
    const result = await context.joinClassroomByInviteCode(inviteCode);
    if (result.error) { setInviteError(result.error); return; }
    setInviteCode(""); setInviteNotice(t("You joined the classroom.", "Bạn đã tham gia lớp học."));
  };
  const invitationResponse = (classId, invitationId, accept) => {
    const result = context.respondToClassInvitation(
      classId,
      invitationId,
      accept,
    );
    setErrors((current) => ({
      ...current,
      [classId]: result.error || "",
    }));
    setNotice(
      result.error
        ? ""
        : t(
            accept
              ? "Classroom invitation accepted."
              : "Classroom invitation declined.",
            accept
              ? "Đã chấp nhận lời mời tham gia lớp học."
              : "Đã từ chối lời mời tham gia lớp học.",
          ),
    );
  };

  const renderClass = (classroom, controls) => {
    const teacher = accounts.find(
      (account) => account.email === classroom.teacherEmail,
    );
    const request = classroom.joinRequests.find(
      (entry) => entry.studentEmail === studentEmail,
    );
    return (
      <Card
        className="classroom-card"
        key={classroom.id}
        data-notification-target={classroom.id}
      >
        <div className="classroom-card-heading">
          <div>
            <h3>{classroom.name}</h3>
            <ClassInformation classroom={classroom} />
          </div>
          <span>{teacher?.profile.name || "Teacher"}</span>
        </div>
        {controls}
      </Card>
    );
  };

  return (
    <>
      {IS_AWS_MODE && (
        <Card className="classroom-invite-join">
          <h2>{t("Join with an invite code", "Tham gia bằng mã mời")}</h2>
          <form onSubmit={joinByInviteCode}>
            <label>{t("Classroom invite code", "Mã mời lớp học")}
              <input value={inviteCode} onChange={(event) => setInviteCode(event.target.value.toUpperCase())} maxLength={10} autoComplete="off" required />
            </label>
            <Button type="submit" disabled={!inviteCode.trim()}>{t("Join classroom", "Tham gia lớp")}</Button>
          </form>
          {inviteError && <p role="alert" className="form-error">{inviteError}</p>}
          {inviteNotice && <p role="status" className="form-success">{inviteNotice}</p>}
        </Card>
      )}
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t("STUDENT WORKSPACE", "KHÔNG GIAN HỌC SINH")}
          </span>
          <h1>{t("Classrooms", "Lớp học")}</h1>
          <p>
            {t(
              "Find a class, review the details, and request to join.",
              "Tìm lớp, xem thông tin và gửi yêu cầu tham gia.",
            )}
          </p>
        </div>
      </div>
      <section className="classroom-section studio-panel" id="enrolled">
        <h2>{t("My classes", "Lớp học của tôi")}</h2>
        {enrolled.length === 0 ? (
          <Card>
            <Empty
              title={t(
                "You are not enrolled in a class yet",
                "Bạn chưa tham gia lớp học nào",
              )}
            >
              {t(
                "Browse active classes below or accept a Teacher invitation.",
                "Xem các lớp đang hoạt động bên dưới hoặc chấp nhận lời mời từ giáo viên.",
              )}
            </Empty>
          </Card>
        ) : (
          <div className="classroom-list">
            {enrolled.map((classroom) =>
              renderClass(
                classroom,
                <p className={`classroom-state ${classroom.status}`}>
                  Enrolled · {classroom.status}
                </p>,
              ),
            )}
          </div>
        )}
      </section>
      <section className="classroom-section studio-panel">
        <h2>{t("My join requests", "Yêu cầu tham gia của tôi")}</h2>
        {allClasses.some((classroom) =>
          classroom.joinRequests.some(
            (request) => request.studentEmail === studentEmail,
          ),
        ) ? (
          <div className="classroom-list">
            {allClasses.flatMap((classroom) =>
              classroom.joinRequests
                .filter((request) => request.studentEmail === studentEmail)
                .map((request) =>
                  renderClass(
                    classroom,
                    <span
                      className={`classroom-state ${request.status}`}
                      key={request.id}
                    >
                      {request.status}
                    </span>,
                  ),
                ),
            )}
          </div>
        ) : (
          <Card>
            <Empty title={t("No join requests", "Chưa có yêu cầu tham gia")}>
              {t(
                "Requests you send will be listed here.",
                "Các yêu cầu bạn gửi sẽ hiển thị tại đây.",
              )}
            </Empty>
          </Card>
        )}
      </section>
      <section
        id="teacher-invitations"
        className="classroom-section studio-panel"
      >
        <h2>{t("Teacher invitations", "Lời mời từ giáo viên")}</h2>
        {notice && (
          <p className="form-success" role="status" aria-live="polite">
            {notice}
          </p>
        )}
        {invitations.length === 0 ? (
          <Card>
            <Empty
              title={t("No pending invitations", "Không có lời mời đang chờ")}
            >
              {t(
                "New invitations will appear here.",
                "Lời mời mới sẽ hiển thị tại đây.",
              )}
            </Empty>
          </Card>
        ) : (
          <div className="classroom-list">
            {invitations.map(({ classroom, invitation }) =>
              renderClass(
                classroom,
                <>
                  <span className="classroom-state pending">pending</span>
                  <div className="classroom-card-actions">
                    <Button
                      onClick={() =>
                        invitationResponse(classroom.id, invitation.id, true)
                      }
                    >
                      {t("Accept invitation", "Chấp nhận lời mời")}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        invitationResponse(classroom.id, invitation.id, false)
                      }
                    >
                      {t("Decline", "Từ chối")}
                    </Button>
                  </div>
                  {errors[classroom.id] && (
                    <p className="form-error">{errors[classroom.id]}</p>
                  )}
                </>,
              ),
            )}
          </div>
        )}
      </section>
      <section className="classroom-section classroom-browse studio-panel">
        <div className="classroom-section-heading">
          <div>
            <h2>{t("Browse classes", "Tìm lớp học")}</h2>
            <p className="muted">
              {t(
                "Only active classes can accept requests.",
                "Chỉ lớp đang hoạt động mới nhận yêu cầu tham gia.",
              )}
            </p>
          </div>
        </div>
        <div className="classroom-filters">
          <label>
            {t("Search classes", "Tìm kiếm lớp học")}
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t(
                "Name, subject, grade, or description",
                "Tên, môn học, khối lớp hoặc mô tả",
              )}
            />
          </label>
          <label>
            {t("Subject", "Môn học")}
            <select
              value={subjectFilter}
              onChange={(event) => setSubjectFilter(event.target.value)}
            >
              <option value="">{t("All subjects", "Tất cả môn học")}</option>
              {subjects.map((subject) => (
                <option key={subject}>{subject}</option>
              ))}
            </select>
          </label>
          <label>
            {t("Grade level", "Khối lớp")}
            <select
              value={gradeFilter}
              onChange={(event) => setGradeFilter(event.target.value)}
            >
              <option value="">
                {t("All grade levels", "Tất cả khối lớp")}
              </option>
              {grades.map((grade) => (
                <option key={grade}>{grade}</option>
              ))}
            </select>
          </label>
        </div>
        {available.length === 0 ? (
          <Card>
            <Empty
              title={t(
                "No matching available classes",
                "Không có lớp học phù hợp",
              )}
            >
              {t(
                "Try changing your search or filters.",
                "Hãy thay đổi từ khóa hoặc bộ lọc.",
              )}
            </Empty>
          </Card>
        ) : (
          <div className="classroom-list">
            {available.map((classroom) =>
              renderClass(
                classroom,
                <>
                  <details className="classroom-details">
                    <summary>
                      {t("View class details", "Xem thông tin lớp")}
                    </summary>
                    <p>
                      {classroom.description ||
                        t("No description provided.", "Chưa có mô tả.")}
                    </p>
                    <p>
                      {t("Teacher:", "Giáo viên:")}{" "}
                      {accounts.find(
                        (account) => account.email === classroom.teacherEmail,
                      )?.profile.name || "Teacher"}
                    </p>
                  </details>
                  {classroom.joinRequests.some(
                    (entry) =>
                      entry.studentEmail === studentEmail &&
                      entry.status === "pending",
                  ) ? (
                    <span className="classroom-state pending">
                      {t("Join request pending", "Yêu cầu tham gia đang chờ")}
                    </span>
                  ) : (
                    <>
                      {classroom.joinRequests.some(
                        (entry) =>
                          entry.studentEmail === studentEmail &&
                          entry.status === "rejected",
                      ) && (
                        <span className="classroom-state rejected">
                          {t(
                            "Previous request rejected",
                            "Yêu cầu trước đó đã bị từ chối",
                          )}
                        </span>
                      )}
                      <Button onClick={() => requestMembership(classroom.id)}>
                        {t("Request to join", "Gửi yêu cầu tham gia")}
                      </Button>
                    </>
                  )}
                  {errors[classroom.id] && (
                    <p className="form-error">{errors[classroom.id]}</p>
                  )}
                </>,
              ),
            )}
          </div>
        )}
      </section>
    </>
  );
}

export default function ClassroomPage() {
  const context = useDemo();
  const { state } = context;
  const role = state.profile.role || "Student";
  if (!["Teacher", "Student"].includes(role))
    return <Navigate to="/dashboard" replace />;
  return role === "Teacher" ? (
    <TeacherClassrooms state={state} context={context} />
  ) : (
    <StudentClassrooms state={state} context={context} />
  );
}
