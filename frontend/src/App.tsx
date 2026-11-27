import { useEffect } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { Layout } from "./components/Layout.js";
import { SessionProvider } from "./lib/session.js";
import Landing from "./pages/Landing.js";
import Login from "./pages/Login.js";
import Register from "./pages/Register.js";
import Onboarding from "./pages/Onboarding.js";
import Courses from "./pages/Courses.js";
import CourseDetail from "./pages/CourseDetail.js";
import Lesson from "./pages/Lesson.js";
import Dashboard from "./pages/Dashboard.js";
import Review from "./pages/Review.js";
import Quiz from "./pages/Quiz.js";
import Status from "./pages/Status.js";
import AdminHome from "./pages/admin/AdminHome.js";
import AdminCourse from "./pages/admin/AdminCourse.js";
import AdminLesson from "./pages/admin/AdminLesson.js";
import { AdminGuard } from "./components/AdminGuard.js";
import NotFound from "./pages/NotFound.js";

const TITLES: Array<[RegExp, string]> = [
  [/^\/$/, "SaySo — learn a language"],
  [/^\/admin$/, "Content tools · SaySo"],
  [/^\/admin\/courses\/[^/]+$/, "Course editor · SaySo"],
  [/^\/admin\/lessons\/[^/]+$/, "Lesson editor · SaySo"],
  [/^\/dashboard$/, "Your progress · SaySo"],
  [/^\/review$/, "Review your words · SaySo"],
  [/^\/lessons\/[^/]+$/, "Lesson · SaySo"],
  [/^\/quizzes\/[^/]+$/, "Quiz · SaySo"],
  [/^\/courses\/[^/]+$/, "Course · SaySo"],
  [/^\/courses$/, "Courses · SaySo"],
  [/^\/onboarding$/, "Your language · SaySo"],
  [/^\/login$/, "Sign in · SaySo"],
  [/^\/register$/, "Create an account · SaySo"],
  [/^\/status$/, "Connection status · SaySo"]
];

function DocumentTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = TITLES.find(([pattern]) => pattern.test(pathname))?.[1] ?? "Page not found · SaySo";
  }, [pathname]);
  return null;
}

// Served from a sub-path on a static host the router needs the prefix; in the Node build BASE_URL is "/".
const BASE = import.meta.env.BASE_URL.replace(/\/+$/, "") || "/";

export default function App() {
  return (
    <SessionProvider>
      <BrowserRouter basename={BASE}>
        <DocumentTitle />
        <Layout>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/review" element={<Review />} />
            <Route path="/courses" element={<Courses />} />
            <Route path="/courses/:courseId" element={<CourseDetail />} />
            <Route path="/lessons/:lessonId" element={<Lesson />} />
            <Route path="/quizzes/:quizId" element={<Quiz />} />
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/status" element={<Status />} />
            <Route path="/admin" element={<AdminGuard><AdminHome /></AdminGuard>} />
            <Route path="/admin/courses/:courseId" element={<AdminGuard><AdminCourse /></AdminGuard>} />
            <Route path="/admin/lessons/:lessonId" element={<AdminGuard><AdminLesson /></AdminGuard>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </SessionProvider>
  );
}
