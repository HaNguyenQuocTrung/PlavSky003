import { Routes, Route, Navigate } from "react-router-dom";
import { PublicLayout, AppLayout } from "./layouts/Layouts";
import {
  Home,
  About,
  Contact,
  Login,
  Register,
  AdminBootstrap,
  NotFound,
} from "./pages/PublicPages";
import {
  Dashboard,
  LearningPaths,
  PathDetail,
  Lesson,
} from "./pages/LearningPages";
import {
  Practice,
  Quizzes,
  QuizAttempt,
  QuizResult,
  Progress,
  History,
  Profile,
} from "./pages/ActivityPages";
import MejinPage from "./pages/MejinPage";
import GoalsPage from "./pages/GoalsPage";
import ClassroomPage from "./pages/ClassroomPage";
import AdminRegistrationCodes from "./pages/AdminRegistrationCodes";
import {
  AdminAccounts,
  AdminFeedback,
  AdminQuestions,
} from "./pages/AdminManagement";
import {
  AdminActivity,
  AdminAssignments,
  AdminClassrooms,
  AdminConnections,
} from "./pages/AdminSystemManagement";
import { TeacherQuestionBank } from "./pages/QuestionBankPage";
import {
  StudentAssignmentAttempt,
  StudentAssignments,
  TeacherAssignmentReview,
  TeacherAssignments,
} from "./pages/AssignmentPages";
import { useDemo } from "./context/DemoContext";
import TeacherAnalytics from "./pages/TeacherAnalytics";
export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/admin-bootstrap" element={<AdminBootstrap />} />
      </Route>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<Dashboard />} />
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
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/learning-paths" element={<LearningPaths />} />
        <Route path="/learning-paths/:id" element={<PathDetail />} />
        <Route
          path="/learning-paths/:id/lessons/:lessonId"
          element={<Lesson />}
        />
        <Route path="/mejin" element={<MejinPage />} />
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
  );
}

function RoleAssignments() {
  const { state } = useDemo();
  if (state.profile.role === "Teacher") return <TeacherAssignments />;
  if (state.profile.role === "Student") return <StudentAssignments />;
  return <StudentAssignments />;
}
