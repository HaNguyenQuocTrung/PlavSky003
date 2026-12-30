import { Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense } from "react";
import { PublicLayout, AppLayout } from "./layouts/Layouts";
const PlavSkyAIPage = lazy(() => import("./pages/PlavSkyAIPage"));
import { useDemo } from "./context/DemoContext";
const lazyNamed = (loader, name) => lazy(() => loader().then((module) => ({ default: module[name] })));
const Home = lazyNamed(() => import("./pages/PublicPages"), "Home");
const About = lazyNamed(() => import("./pages/PublicPages"), "About");
const Contact = lazyNamed(() => import("./pages/PublicPages"), "Contact");
const ForgotPassword = lazyNamed(() => import("./pages/PublicPages"), "ForgotPassword");
const Login = lazyNamed(() => import("./pages/PublicPages"), "Login");
const Register = lazyNamed(() => import("./pages/PublicPages"), "Register");
const NotFound = lazyNamed(() => import("./pages/PublicPages"), "NotFound");
const Dashboard = lazyNamed(() => import("./pages/LearningPages"), "Dashboard");
const LearningPaths = lazyNamed(() => import("./pages/LearningPages"), "LearningPaths");
const PathDetail = lazyNamed(() => import("./pages/LearningPages"), "PathDetail");
const Lesson = lazyNamed(() => import("./pages/LearningPages"), "Lesson");
const LearningReview = lazyNamed(() => import("./pages/LearningPages"), "LearningReview");
const LearningPlacement = lazyNamed(() => import("./pages/LearningPages"), "LearningPlacement");
const Practice = lazyNamed(() => import("./pages/ActivityPages"), "Practice");
const Quizzes = lazyNamed(() => import("./pages/ActivityPages"), "Quizzes");
const QuizAttempt = lazyNamed(() => import("./pages/ActivityPages"), "QuizAttempt");
const QuizResult = lazyNamed(() => import("./pages/ActivityPages"), "QuizResult");
const Progress = lazyNamed(() => import("./pages/ActivityPages"), "Progress");
const History = lazyNamed(() => import("./pages/ActivityPages"), "History");
const Profile = lazyNamed(() => import("./pages/ActivityPages"), "Profile");
const GoalsPage = lazy(() => import("./pages/GoalsPage"));
const ParentOverviewPage = lazyNamed(() => import("./pages/ParentPages"), "ParentOverviewPage");
const ParentConnectionsPage = lazyNamed(() => import("./pages/ParentPages"), "ParentConnectionsPage");
const ParentProgressPage = lazyNamed(() => import("./pages/ParentPages"), "ParentProgressPage");
const ParentAssignmentsPage = lazyNamed(() => import("./pages/ParentPages"), "ParentAssignmentsPage");
const ParentGoalsPage = lazyNamed(() => import("./pages/ParentPages"), "ParentGoalsPage");
const ClassroomPage = lazy(() => import("./pages/ClassroomPage"));
const AdminRegistrationCodes = lazy(() => import("./pages/AdminRegistrationCodes"));
const AdminAccounts = lazyNamed(() => import("./pages/AdminManagement"), "AdminAccounts");
const AdminFeedback = lazyNamed(() => import("./pages/AdminManagement"), "AdminFeedback");
const AdminQuestions = lazyNamed(() => import("./pages/AdminManagement"), "AdminQuestions");
const AdminActivity = lazyNamed(() => import("./pages/AdminSystemManagement"), "AdminActivity");
const AdminAssignments = lazyNamed(() => import("./pages/AdminSystemManagement"), "AdminAssignments");
const AdminClassrooms = lazyNamed(() => import("./pages/AdminSystemManagement"), "AdminClassrooms");
const AdminConnections = lazyNamed(() => import("./pages/AdminSystemManagement"), "AdminConnections");
const AdminAISettings = lazy(() => import("./pages/AdminAISettings"));
const TeacherQuestionBank = lazyNamed(() => import("./pages/QuestionBankPage"), "TeacherQuestionBank");
const StudentAssignmentAttempt = lazyNamed(() => import("./pages/AssignmentPages"), "StudentAssignmentAttempt");
const StudentAssignments = lazyNamed(() => import("./pages/AssignmentPages"), "StudentAssignments");
const TeacherAssignmentReview = lazyNamed(() => import("./pages/AssignmentPages"), "TeacherAssignmentReview");
const TeacherAssignments = lazyNamed(() => import("./pages/AssignmentPages"), "TeacherAssignments");
const TeacherAnalytics = lazy(() => import("./pages/TeacherAnalytics"));
export default function App() {
  return (
    <Suspense fallback={<main className="app-main">Loading workspace…</main>}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
      </Route>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<RoleDashboard />} />
        <Route path="/parent/connections" element={<ParentConnectionsPage />} />
        <Route path="/parent/progress" element={<ParentProgressPage />} />
        <Route path="/parent/assignments" element={<ParentAssignmentsPage />} />
        <Route path="/parent/goals" element={<ParentGoalsPage />} />
        <Route path="/teacher-analytics" element={<TeacherAnalytics />} />
        <Route path="/assignments" element={<RoleAssignments />} />
        <Route
          path="/assignments/:assignmentId"
          element={<StudentAssignmentAttempt />}
        />
        <Route
          path="/assignments/:assignmentId/submissions"
          element={<TeacherAssignmentReview />}
        />
        <Route path="/classrooms" element={<ClassroomPage />} />
        <Route path="/question-bank" element={<TeacherQuestionBank />} />
        <Route
          path="/admin/registration-codes"
          element={<AdminRegistrationCodes />}
        />
        <Route path="/admin/accounts" element={<AdminAccounts />} />
        <Route path="/admin/classrooms" element={<AdminClassrooms />} />
        <Route path="/admin/connections" element={<AdminConnections />} />
        <Route path="/admin/questions" element={<AdminQuestions />} />
        <Route path="/admin/assignments" element={<AdminAssignments />} />
        <Route path="/admin/feedback" element={<AdminFeedback />} />
        <Route path="/admin/activity" element={<AdminActivity />} />
        <Route path="/admin/ai" element={<AdminAISettings />} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/learning-paths" element={<LearningPaths />} />
        <Route path="/learning-review/:mode" element={<LearningReview />} />
        <Route path="/learning-placement" element={<LearningPlacement />} />
        <Route path="/learning-paths/:id" element={<PathDetail />} />
        <Route
          path="/learning-paths/:id/lessons/:lessonId/:view?"
          element={<Lesson />}
        />
        <Route path="/ai" element={<PlavSkyAIPage />} />
        <Route path="/mejin" element={<Navigate to="/ai" replace />} />
        <Route path="/practice" element={<Practice />} />
        <Route path="/quizzes" element={<Quizzes />} />
        <Route path="/quizzes/:quizId" element={<QuizAttempt />} />
        <Route path="/quizzes/:quizId/result" element={<QuizResult />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/history" element={<History />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/settings" element={<Navigate to="/profile" replace />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  );
}

function RoleDashboard() {
  const { state } = useDemo();
  if (state.profile.role === "Parent") return <ParentOverviewPage />;
  return <Dashboard />;
}

function RoleAssignments() {
  const { state } = useDemo();
  if (state.profile.role === "Teacher") return <TeacherAssignments />;
  if (state.profile.role === "Student") return <StudentAssignments />;
  return <StudentAssignments />;
}
