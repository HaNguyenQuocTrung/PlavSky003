import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Card, Empty } from "../components/UI";
import { getStoredAccounts, useDemo } from "../context/DemoContext";

const emptyClassForm = {
  name: "",
  subject: "",
  gradeLevel: "",
  description: "",
};

function ClassInformation({ classroom }) {
  return (
    <>
      <div className="classroom-tags">
        <span>{classroom.subject}</span>
        <span>{classroom.gradeLevel}</span>
        <span className={`classroom-state ${classroom.status}`}>
          {classroom.status}
        </span>
      </div>
      <p className="classroom-description">
        {classroom.description || "No description provided."}
      </p>
    </>
  );
}

function TeacherClassrooms({ state, context }) {
  const [form, setForm] = useState(emptyClassForm);
  const [editingId, setEditingId] = useState("");
  const [error, setError] = useState("");
  const [studentIds, setStudentIds] = useState({});
  const [inviteErrors, setInviteErrors] = useState({});
  const [showArchived, setShowArchived] = useState(false);
  const teacherEmail = state.profile.email.trim().toLowerCase();
  const classrooms = (Array.isArray(state.classrooms) ? state.classrooms : [])
    .filter((item) => item.teacherEmail === teacherEmail)
    .filter((item) => showArchived || item.status === "active");
  const accounts = getStoredAccounts(state);

  const saveClass = (event) => {
    event.preventDefault();
    const result = editingId
      ? context.updateClassroom(editingId, form)
      : context.createClassroom(form);
    if (result.error) {
      setError(result.error);
      return;
    }
    setForm(emptyClassForm);
    setEditingId("");
    setError("");
  };
  const editClass = (classroom) => {
    setEditingId(classroom.id);
    setForm({
      name: classroom.name,
      subject: classroom.subject,
      gradeLevel: classroom.gradeLevel,
      description: classroom.description,
    });
    setError("");
  };
  const invite = (classroom) => {
    const result = context.inviteStudentToClass(
      classroom.id,
      studentIds[classroom.id] || "",
    );
    setInviteErrors((current) => ({
      ...current,
      [classroom.id]: result.error || "Invitation sent. Student acceptance is required.",
    }));
    if (!result.error)
      setStudentIds((current) => ({ ...current, [classroom.id]: "" }));
  };

  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">TEACHER WORKSPACE</span>
          <h1>Classrooms</h1>
          <p>Create classes, review join requests, and invite Students.</p>
        </div>
      </div>
      <Card className="classroom-form-card" id="owned">
        <span className="eyebrow">{editingId ? "EDIT CLASS" : "NEW CLASS"}</span>
        <h2>{editingId ? "Update class information" : "Create a class"}</h2>
        <form className="classroom-form" onSubmit={saveClass}>
          <label>
            Class name
            <input
              required
              value={form.name}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
            />
          </label>
          <label>
            Subject
            <input
              required
              value={form.subject}
              onChange={(event) =>
                setForm({ ...form, subject: event.target.value })
              }
            />
          </label>
          <label>
            Grade level
            <input
              required
              value={form.gradeLevel}
              onChange={(event) =>
                setForm({ ...form, gradeLevel: event.target.value })
              }
            />
          </label>
          <label className="classroom-form-wide">
            Description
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
            <Button type="submit">
              {editingId ? "Save class" : "Create class"}
            </Button>
            {editingId && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEditingId("");
                  setForm(emptyClassForm);
                  setError("");
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </form>
      </Card>

      <div className="classroom-section-heading">
        <h2>Your classes</h2>
        <Button
          variant="ghost"
          onClick={() => setShowArchived((value) => !value)}
        >
          {showArchived ? "Hide archived" : "Show archived"}
        </Button>
      </div>
      <div className="classroom-list">
        {classrooms.length === 0 ? (
          <Card>
            <Empty
              title={showArchived ? "No classes found" : "No active classes"}
            >
              {showArchived
                ? "Classes you create will be listed here."
                : "Create a class to begin managing your classroom."}
            </Empty>
          </Card>
        ) : (
          classrooms.map((classroom) => {
            const requests = classroom.joinRequests;
            return (
              <Card className="classroom-card" key={classroom.id}>
                <div className="classroom-card-heading">
                  <div>
                    <h3>{classroom.name}</h3>
                    <ClassInformation classroom={classroom} />
                  </div>
                  <span>{classroom.members.length} enrolled</span>
                </div>
                <div className="classroom-card-actions">
                  <Button
                    variant="secondary"
                    disabled={classroom.status !== "active"}
                    onClick={() => editClass(classroom)}
                  >
                    Edit
                  </Button>
                  {classroom.status === "active" && (
                    <Button
                      variant="ghost"
                      onClick={() => context.archiveClassroom(classroom.id)}
                    >
                      Archive
                    </Button>
                  )}
                </div>
                {classroom.status === "active" && (
                  <div className="classroom-invite-form">
                    <label htmlFor={`invite-${classroom.id}`}>
                      Invite a Student by Student ID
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
                                    context.respondToClassJoinRequest(
                                      classroom.id,
                                      request.id,
                                      "approved",
                                    )
                                  }
                                >
                                  Approve
                                </Button>
                                <Button
                                  variant="secondary"
                                  onClick={() =>
                                    context.respondToClassJoinRequest(
                                      classroom.id,
                                      request.id,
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
                  {classroom.members.length === 0 ? (
                    <p className="muted">No Students enrolled yet.</p>
                  ) : (
                    classroom.members.map((email) => {
                      const student = accounts.find(
                        (account) => account.email === email,
                      );
                      return (
                        <div className="classroom-person-row" key={email}>
                          <div>
                            <b>{student?.profile.name || "Student"}</b>
                            <small>{email}</small>
                          </div>
                          <span className="classroom-state approved">
                            enrolled
                          </span>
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
                        (account) =>
                          account.email === invitation.studentEmail,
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
                          <span className={`classroom-state ${invitation.status}`}>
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
    </>
  );
}

function StudentClassrooms({ state, context }) {
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [errors, setErrors] = useState({});
  const studentEmail = state.profile.email.trim().toLowerCase();
  const allClasses = Array.isArray(state.classrooms) ? state.classrooms : [];
  const activeClasses = allClasses.filter(
    (classroom) => classroom.status === "active",
  );
  const subjects = [...new Set(activeClasses.map((item) => item.subject))].sort();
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
      return !query || [
        classroom.name,
        classroom.subject,
        classroom.gradeLevel,
        classroom.description,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [activeClasses, studentEmail, search, subjectFilter, gradeFilter]);

  const requestMembership = (classId) => {
    const result = context.requestClassroomMembership(classId);
    setErrors((current) => ({ ...current, [classId]: result.error || "" }));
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
  };

  const renderClass = (classroom, controls) => {
    const teacher = accounts.find(
      (account) => account.email === classroom.teacherEmail,
    );
    const request = classroom.joinRequests.find(
      (entry) => entry.studentEmail === studentEmail,
    );
    return (
      <Card className="classroom-card" key={classroom.id}>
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
      <div className="page-title">
        <div>
          <span className="eyebrow">STUDENT WORKSPACE</span>
          <h1>Classrooms</h1>
          <p>Find a class, review the details, and request to join.</p>
        </div>
      </div>
      <section className="classroom-section studio-panel" id="enrolled">
        <h2>My classes</h2>
        {enrolled.length === 0 ? (
          <Card>
            <Empty title="You are not enrolled in a class yet">
              Browse active classes below or accept a Teacher invitation.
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
        <h2>My join requests</h2>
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
            <Empty title="No join requests">
              Requests you send will be listed here.
            </Empty>
          </Card>
        )}
      </section>
      <section className="classroom-section studio-panel">
        <h2>Teacher invitations</h2>
        {invitations.length === 0 ? (
          <Card>
            <Empty title="No pending invitations">
              New invitations will appear here.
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
                        invitationResponse(
                          classroom.id,
                          invitation.id,
                          true,
                        )
                      }
                    >
                      Accept invitation
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        invitationResponse(
                          classroom.id,
                          invitation.id,
                          false,
                        )
                      }
                    >
                      Decline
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
            <h2>Browse classes</h2>
            <p className="muted">Only active classes can accept requests.</p>
          </div>
        </div>
        <div className="classroom-filters">
          <label>
            Search classes
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, subject, grade, or description"
            />
          </label>
          <label>
            Subject
            <select
              value={subjectFilter}
              onChange={(event) => setSubjectFilter(event.target.value)}
            >
              <option value="">All subjects</option>
              {subjects.map((subject) => (
                <option key={subject}>{subject}</option>
              ))}
            </select>
          </label>
          <label>
            Grade level
            <select
              value={gradeFilter}
              onChange={(event) => setGradeFilter(event.target.value)}
            >
              <option value="">All grade levels</option>
              {grades.map((grade) => (
                <option key={grade}>{grade}</option>
              ))}
            </select>
          </label>
        </div>
        {available.length === 0 ? (
          <Card>
            <Empty title="No matching available classes">
              Try changing your search or filters.
            </Empty>
          </Card>
        ) : (
          <div className="classroom-list">
            {available.map((classroom) =>
              renderClass(
                classroom,
                <>
                  <details className="classroom-details">
                    <summary>View class details</summary>
                    <p>
                      {classroom.description || "No description provided."}
                    </p>
                    <p>
                      Teacher:{" "}
                      {accounts.find(
                        (account) =>
                          account.email === classroom.teacherEmail,
                      )?.profile.name || "Teacher"}
                    </p>
                  </details>
                  {classroom.joinRequests.some(
                    (entry) =>
                      entry.studentEmail === studentEmail &&
                      entry.status === "pending",
                  ) ? (
                    <span className="classroom-state pending">
                      Join request pending
                    </span>
                  ) : (
                    <>
                      {classroom.joinRequests.some(
                        (entry) =>
                          entry.studentEmail === studentEmail &&
                          entry.status === "rejected",
                      ) && (
                        <span className="classroom-state rejected">
                          Previous request rejected
                        </span>
                      )}
                      <Button onClick={() => requestMembership(classroom.id)}>
                        Request to join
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
