import { Routes, Route } from "react-router-dom";
import { PublicLayout, AppLayout } from "./layouts/Layouts";
import {
  Home,
  About,
  Contact,
  Login,
  Register,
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
  Settings,
} from "./pages/ActivityPages";
import MejinPage from "./pages/MejinPage";
import GoalsPage from "./pages/GoalsPage";
export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
      </Route>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<Dashboard />} />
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
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
