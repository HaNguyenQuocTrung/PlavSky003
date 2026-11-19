import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Card, Empty, ProgressBar } from "../components/UI";
import { useDemo } from "../context/DemoContext";
import { paths, quizzes } from "../data/learningData";
import { useUiText } from "../context/SettingsContext";

const assignmentStatuses = [
  "All",
  "Not Started",
  "In Progress",
  "Submitted",
  "Graded",
  "Overdue",
  "Archived",
];

function Metric({ value, label, detail }) {
  return (
    <Card className="analytics-metric">
      <b>{value}</b>
      <span>{label}</span>
      {detail && <small>{detail}</small>}
    </Card>
  );
}

function StudentDetail({ student }) {
  const t = useUiText();
  const totalLessons = paths.reduce(
    (total, path) => total + path.lessons.length,
    0,
  );
  const completedLessons = Math.min(student.completedLessons, totalLessons);
  const progressPercent = totalLessons
    ? Math.round((completedLessons / totalLessons) * 100)
    : 0;
  const pathRows = paths.map((path) => {
    const completed = (student.progress[path.id] || []).length;
    return {
      id: path.id,
      title: path.title,
      completed: Math.min(completed, path.lessons.length),
      total: path.lessons.length,
    };
  });
  const recentActivities = [...student.history]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 10);
  const datedQuizResults = student.quizResults
    .filter((result) => result.date && Number.isFinite(new Date(result.date).getTime()))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const quizTrend =
    datedQuizResults.length >= 3
      ? "Result history is available across multiple quizzes. The app stores the latest result per quiz, not repeated attempts."
      : t("Trend unavailable: more dated quiz results are needed.", "Chưa thể xác định xu hướng: cần thêm kết quả kiểm tra có ngày.");

  return (
    <div className="analytics-student-detail">
      <div className="analytics-student-heading">
        <div>
          <span className="eyebrow">{t("INDIVIDUAL STUDENT", "HỌC SINH")}</span>
          <h2>{student.name}</h2>
          <p>
            {student.studentId
              ? `Student ID ${student.studentId.slice(0, 6)}****`
              : t("Student ID unavailable", "Không có mã học sinh")}
          </p>
        </div>
      </div>
      <div className="analytics-metrics">
        <Metric value={`${progressPercent}%`} label={t("Overall lesson completion", "Tỷ lệ hoàn thành bài học")} />
        <Metric value={student.xp} label={t("Recorded XP", "XP đã ghi nhận")} />
        <Metric
          value={`${completedLessons}/${totalLessons}`}
          label={t("Completed lessons", "Bài học đã hoàn thành")}
        />
        <Metric
          value={
            student.averageQuizPercentage === null
              ? "—"
              : `${student.averageQuizPercentage}%`
          }
          label={t("Quiz average", "Điểm kiểm tra trung bình")}
          detail={
            student.quizResults.length
              ? `Across ${student.quizResults.length} recorded quiz result${student.quizResults.length === 1 ? "" : "s"}`
              : t("No recorded quiz results", "Chưa có kết quả kiểm tra")
          }
        />
      </div>

      <Card className="analytics-detail-card">
        <h3>{t("Learning Paths", "Lộ trình học")}</h3>
        {pathRows.map((path) => (
          <div className="analytics-path-row" key={path.id}>
            <div>
              <b>{path.title}</b>
              <small>
                {path.completed}/{path.total} {t("lessons", "bài học")}
              </small>
            </div>
            <ProgressBar
              value={path.total ? Math.round((path.completed / path.total) * 100) : 0}
            />
          </div>
        ))}
      </Card>

      <div className="analytics-detail-grid">
        <Card className="analytics-detail-card">
          <h3>{t("Quiz Performance", "Kết quả kiểm tra")}</h3>
          {student.quizResults.length === 0 ? (
            <p className="muted">{t("No quiz results are recorded.", "Chưa có kết quả kiểm tra được ghi nhận.")}</p>
          ) : (
            student.quizResults.map((result) => {
              const quiz = quizzes.find((item) => item.id === result.quizId);
              return (
                <div className="analytics-record-row" key={result.quizId}>
                  <b>{quiz?.title || result.quizId}</b>
                  <span>
                    {result.score}/{result.total} ({result.percentage}%)
                  </span>
                  <small>
                    {result.date
                      ? new Date(result.date).toLocaleString()
                      : t("Date unavailable", "Không có ngày")}
                  </small>
                </div>
              );
            })
          )}
          <p className="analytics-note">{quizTrend}</p>
        </Card>
        <Card className="analytics-detail-card">
          <h3>{t("Learning Activity", "Hoạt động học tập")}</h3>
          {recentActivities.length === 0 ? (
            <p className="muted">{t("No activity history is available for this Student.", "Học sinh này chưa có lịch sử hoạt động.")}</p>
          ) : (
            recentActivities.map((activity) => (
              <div
                className="analytics-record-row"
                key={`${activity.id}:${activity.date}`}
              >
                <b>{activity.label}</b>
                <span>{activity.detail || t("No additional detail", "Không có chi tiết bổ sung")}</span>
                <small>{new Date(activity.date).toLocaleString()}</small>
              </div>
            ))
          )}
          <p className="analytics-note">
            {t("Activity is based on the history retained in the Student’s demo profile.", "Hoạt động được tổng hợp từ lịch sử lưu trong hồ sơ học sinh bản demo.")}
          </p>
        </Card>
      </div>

      <Card className="analytics-detail-card">
        <h3>{t("Assignments in this class", "Bài tập trong lớp")}</h3>
        {student.assignments.length === 0 ? (
          <p className="muted">{t("No published assignment records are available for this Student in this class.", "Chưa có bài tập được đăng cho học sinh này trong lớp.")}</p>
        ) : (
          <div className="analytics-table-wrap">
            <table className="analytics-table">
              <thead>
                <tr>
                  <th>{t("Assignment", "Bài tập")}</th>
                  <th>{t("Status", "Trạng thái")}</th>
                  <th>{t("Score", "Điểm")}</th>
                  <th>{t("Submitted", "Đã nộp")}</th>
                  <th>{t("Late", "Muộn")}</th>
                  <th>{t("Feedback", "Nhận xét")}</th>
                </tr>
              </thead>
              <tbody>
                {student.assignments.map((assignment) => (
                  <tr key={assignment.id}>
                    <td>{assignment.title}</td>
                    <td>{assignment.status}</td>
                    <td>
                      {assignment.score === null
                        ? "Not graded"
                        : `${assignment.score}/${assignment.totalPoints}`}
                    </td>
                    <td>
                      {assignment.submittedAt
                        ? new Date(assignment.submittedAt).toLocaleString()
                        : "—"}
                    </td>
                    <td>{assignment.late ? "Yes" : assignment.submittedAt ? "No" : "—"}</td>
                    <td>{assignment.feedback || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export default function TeacherAnalytics() {
  const t = useUiText();
  const { state, getTeacherAnalytics } = useDemo();
  const [classId, setClassId] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedStudentEmail, setSelectedStudentEmail] = useState("");
  const analytics = getTeacherAnalytics();
  const selectedClass =
    analytics?.classes.find((classroom) => classroom.id === classId) ||
    analytics?.classes[0] ||
    null;
  const selectedStudent =
    selectedClass?.students.find(
      (student) => student.email === selectedStudentEmail,
    ) || null;
  const visibleStudents = useMemo(() => {
    if (!selectedClass) return [];
    const query = studentSearch.trim().toLowerCase();
    return selectedClass.students.filter((student) => {
      const matchesSearch =
        !query ||
        student.name.toLowerCase().includes(query) ||
        student.email.toLowerCase().includes(query) ||
        student.studentId.toLowerCase().includes(query);
      const matchesStatus =
        statusFilter === "All" ||
        student.assignments.some(
          (assignment) => assignment.status === statusFilter,
        );
      return matchesSearch && matchesStatus;
    });
  }, [selectedClass, studentSearch, statusFilter]);
  if (!state.authenticated || state.profile.role !== "Teacher" || !analytics)
    return <Navigate to="/dashboard" replace />;
  const activeClasses = analytics.classes.filter(
    (classroom) => classroom.status === "active",
  );
  const totalExpected = activeClasses.reduce(
    (total, classroom) => total + classroom.expectedSubmissions,
    0,
  );
  const totalSubmitted = activeClasses.reduce(
    (total, classroom) => total + classroom.submittedCount,
    0,
  );
  const totalInProgress = activeClasses.reduce(
    (total, classroom) => total + classroom.inProgressCount,
    0,
  );
  const totalGraded = activeClasses.reduce(
    (total, classroom) => total + classroom.gradedCount,
    0,
  );
  const uniqueStudents = new Map(
    activeClasses
      .flatMap((classroom) => classroom.students)
      .map((student) => [student.email, student]),
  );
  const allQuizResults = [...uniqueStudents.values()].flatMap(
    (student) => student.quizResults,
  );
  const totalQuizPoints = allQuizResults.reduce(
    (total, result) => total + result.total,
    0,
  );
  const totalQuizScore = allQuizResults.reduce(
    (total, result) => total + result.score,
    0,
  );
  const overallQuizAverage = totalQuizPoints
    ? Math.round((totalQuizScore / totalQuizPoints) * 100)
    : null;
  const activeAssignments = selectedClass?.assignments.filter(
    (assignment) => assignment.status === "published",
  ).length || 0;

  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">{t("TEACHER WORKSPACE", "KHÔNG GIAN GIÁO VIÊN")}</span>
          <h1>{t("Analytics & Performance", "Phân tích và hiệu quả học tập")}</h1>
          <p>{t("Evidence from classes and learning records you are authorized to manage.", "Dữ liệu từ lớp học và hồ sơ học tập mà bạn được phép quản lý.")}</p>
        </div>
      </div>
      <div className="analytics-metrics analytics-overview-metrics">
        <Metric value={analytics.activeClassCount} label={t("Active classes", "Lớp đang hoạt động")} />
        <Metric value={analytics.totalStudentEnrollments} label={t("Enrolled Students", "Học sinh đã tham gia")} />
        <Metric
          value={
            totalExpected
              ? `${Math.round((totalSubmitted / totalExpected) * 100)}%`
              : "—"
          }
          label={t("Assignment submission rate", "Tỷ lệ nộp bài tập")}
          detail={
            totalExpected
              ? `${totalSubmitted} of ${totalExpected} expected submissions`
              : t("No published assignments", "Chưa có bài tập được đăng")
          }
        />
        <Metric
          value={totalExpected ? `${totalGraded}/${totalExpected}` : "—"}
          label={t("Graded submissions", "Bài nộp đã chấm")}
          detail={`${totalInProgress} in progress`}
        />
        <Metric
          value={overallQuizAverage === null ? "—" : `${overallQuizAverage}%`}
          label={t("Average quiz performance", "Điểm trung bình bài kiểm tra")}
          detail={
            totalQuizPoints
              ? "Weighted by recorded points"
              : t("No recorded quiz results", "Chưa có kết quả kiểm tra")
          }
        />
        <Metric
          value={
            new Set(
              analytics.attentionStudents.map(
                (student) => student.studentEmail,
              ),
            ).size
          }
          label={t("Students requiring attention", "Học sinh cần được hỗ trợ")}
          detail={t("Evidence-based indicators", "Chỉ số dựa trên dữ liệu")}
        />
      </div>
      <p className="analytics-note">
        Empty or unavailable data is shown as “—”; zero scores are retained as
        real results. Figures are derived from currently stored demo records.
      </p>

      {analytics.classes.length === 0 ? (
        <Card>
          <Empty title={t("No classes available", "Chưa có lớp học") }>
            {t("Create a class and approve Student memberships to view class analytics.", "Tạo lớp và duyệt học sinh tham gia để xem số liệu phân tích.")}
          </Empty>
        </Card>
      ) : (
        <>
          <Card className="analytics-class-picker">
            <label>
              {t("Select class", "Chọn lớp")}
              <select
                value={selectedClass.id}
                onChange={(event) => {
                  setClassId(event.target.value);
                  setSelectedStudentEmail("");
                }}
              >
                {analytics.classes.map((classroom) => (
                  <option key={classroom.id} value={classroom.id}>
                    {classroom.name} · {classroom.subject}
                    {classroom.status === "archived" ? " · Archived" : ""}
                  </option>
                ))}
              </select>
            </label>
            <span>
              {selectedClass.gradeLevel} · {selectedClass.studentCount} enrolled
            </span>
          </Card>

          <section className="analytics-section">
            <div className="section-head compact">
              <div>
                <h2>{t("Students Requiring Attention", "Học sinh cần được hỗ trợ")}</h2>
                <p>{t("Indicators are based only on recorded activity and assigned work.", "Các chỉ số chỉ dựa trên hoạt động và bài tập đã được ghi nhận.")}</p>
              </div>
            </div>
            {analytics.attentionStudents.length === 0 ? (
              <Card>
                <p className="muted">
                  {t("No attention indicators are supported by the available records.", "Dữ liệu hiện có chưa cho thấy chỉ báo cần hỗ trợ.")}
                </p>
              </Card>
            ) : (
              <div className="analytics-attention-list">
                {analytics.attentionStudents.map((item, index) => (
                  <Card
                    className="analytics-attention-card"
                    key={`${item.classId}:${item.studentEmail}:${index}`}
                  >
                    <div className="analytics-attention-heading">
                      <div>
                        <b>{item.studentName}</b>
                        <small>{item.className}</small>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          setClassId(item.classId);
                          setSelectedStudentEmail(item.studentEmail);
                        }}
                      >
                        {t("Inspect Student", "Xem học sinh")}
                      </Button>
                    </div>
                    {item.reasons.map((reason, reasonIndex) => (
                      <p
                        className="analytics-attention-reason"
                        key={`${reason.type}:${reasonIndex}`}
                      >
                        <b>{reason.type}:</b> {reason.reason}
                      </p>
                    ))}
                  </Card>
                ))}
              </div>
            )}
          </section>

          <div className="analytics-metrics analytics-class-metrics">
            <Metric value={selectedClass.studentCount} label={t("Students in class", "Học sinh trong lớp")} />
            <Metric
              value={
                selectedClass.submissionRate === null
                  ? "—"
                  : `${selectedClass.submissionRate}%`
              }
              label={t("Submission rate", "Tỷ lệ nộp bài")}
              detail={
                selectedClass.expectedSubmissions
                  ? `${selectedClass.submittedCount}/${selectedClass.expectedSubmissions} submitted`
                  : t("No published assignments", "Chưa có bài tập được đăng")
              }
            />
            <Metric
              value={
                selectedClass.averageAssignmentPercentage === null
                  ? "—"
                  : `${selectedClass.averageAssignmentPercentage}%`
              }
              label={t("Average graded assignment score", "Điểm trung bình bài tập đã chấm")}
              detail={
                selectedClass.gradedSubmissionCount
                  ? `From ${selectedClass.gradedSubmissionCount} graded submission${selectedClass.gradedSubmissionCount === 1 ? "" : "s"}`
                  : t("No graded scores", "Chưa có điểm đã chấm")
              }
            />
            <Metric
              value={
                selectedClass.averageQuizPercentage === null
                  ? "—"
                  : `${selectedClass.averageQuizPercentage}%`
              }
              label={t("Class quiz average", "Điểm kiểm tra trung bình của lớp")}
              detail={
                selectedClass.quizCount
                  ? `${selectedClass.quizCount} recorded results`
                  : t("No recorded quiz results", "Chưa có kết quả kiểm tra")
              }
            />
          </div>

          <section className="analytics-section">
            <div className="section-head compact">
              <div>
                <h2>{t("Class Performance", "Hiệu quả học tập của lớp")}</h2>
                <p>{t("Assignment status for the selected class roster.", "Trạng thái bài tập của danh sách học sinh trong lớp đã chọn.")}</p>
              </div>
            </div>
            {selectedClass.assignments.length === 0 ? (
              <Card>
                <Empty title={t("No assignment records", "Chưa có dữ liệu bài tập") }>
                  {t("Published assignments will appear in class performance.", "Bài tập đã đăng sẽ hiển thị trong phần hiệu quả học tập của lớp.")}
                </Empty>
              </Card>
            ) : (
              <Card className="analytics-detail-card">
                <div className="analytics-assignment-filter">
                  <span>
                    {activeAssignments} published assignment
                    {activeAssignments === 1 ? "" : "s"}
                  </span>
                  <label>
                    Assignment status
                    <select
                      value={statusFilter}
                      onChange={(event) => setStatusFilter(event.target.value)}
                    >
                      {assignmentStatuses.map((status) => (
                        <option key={status}>{status}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="analytics-table-wrap">
                  <table className="analytics-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        {selectedClass.assignments.map((assignment) => (
                          <th key={assignment.id}>
                            {assignment.title}
                            <small>{assignment.status}</small>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleStudents.map((student) => (
                        <tr key={student.email}>
                          <td>
                            <button
                              className="analytics-student-link"
                              type="button"
                              onClick={() =>
                                setSelectedStudentEmail(student.email)
                              }
                            >
                              {student.name}
                            </button>
                          </td>
                          {selectedClass.assignments.map((assignment) => {
                            const record = student.assignments.find(
                              (item) => item.id === assignment.id,
                            );
                            return (
                              <td key={assignment.id}>
                                {record?.status || "—"}
                                {record?.score !== null &&
                                  record?.score !== undefined && (
                                    <small>
                                      {record.score}/{record.totalPoints}
                                    </small>
                                  )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {visibleStudents.length === 0 && (
                  <Empty title="No Students match">
                    Change the assignment status filter.
                  </Empty>
                )}
              </Card>
            )}
          </section>

          <section className="analytics-section">
            <div className="section-head compact">
              <div>
                <h2>Class Roster</h2>
                <p>Search Students and inspect class-specific learning records.</p>
              </div>
            </div>
            <div className="analytics-roster-tools">
              <label>
                Search Students
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(event) => setStudentSearch(event.target.value)}
                  placeholder="Name, email, or Student ID"
                />
              </label>
              <label>
                Assignment status
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  {assignmentStatuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>
            </div>
            {visibleStudents.length === 0 ? (
              <Card>
                <Empty title="No Students match">
                  This class may have no approved members or the search is too narrow.
                </Empty>
              </Card>
            ) : (
              <div className="analytics-roster">
                {visibleStudents.map((student) => {
                  const totalLessons = paths.reduce(
                    (total, path) => total + path.lessons.length,
                    0,
                  );
                  const percent = totalLessons
                    ? Math.round((student.completedLessons / totalLessons) * 100)
                    : 0;
                  return (
                    <Card className="analytics-roster-card" key={student.email}>
                      <div className="analytics-roster-heading">
                        <button
                          className="analytics-student-link"
                          type="button"
                          onClick={() =>
                            setSelectedStudentEmail(
                              selectedStudent?.email === student.email
                                ? ""
                                : student.email,
                            )
                          }
                        >
                          {student.name}
                        </button>
                        <span>
                          {student.studentId
                            ? `${student.studentId.slice(0, 6)}****`
                            : "ID unavailable"}
                        </span>
                      </div>
                      <ProgressBar value={percent} label="Learning path lessons" />
                      <div className="analytics-roster-meta">
                        <span>{student.completedLessons} lessons</span>
                        <span>{student.xp} XP</span>
                        <span>
                          {student.averageQuizPercentage === null
                            ? "Quiz data unavailable"
                            : `${student.averageQuizPercentage}% quiz avg`}
                        </span>
                      </div>
                      {student.attention.map((item, index) => (
                        <p className="analytics-attention-reason" key={`${item.type}:${index}`}>
                          <b>{item.type}:</b> {item.reason}
                        </p>
                      ))}
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {selectedStudent && (
            <section className="analytics-section">
              <div className="section-head compact">
                <div>
                  <h2>Student Details</h2>
                  <p>{selectedClass.name} · {selectedStudent.email}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setSelectedStudentEmail("")}
                >
                  Close
                </Button>
              </div>
              <StudentDetail student={selectedStudent} />
            </section>
          )}
        </>
      )}
    </>
  );
}
