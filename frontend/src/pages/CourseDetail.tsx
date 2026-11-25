import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchCourse, type CourseDetail as CourseDetailData } from "../lib/catalog.js";
import { ApiError, messageOf } from "../lib/api.js";
import { Badge, EmptyState, LoadingBlock, ProblemBlock } from "../components/ui.js";

type DetailState =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error"; message: string }
  | { kind: "ready"; course: CourseDetailData };

export default function CourseDetail() {
  const { courseId = "" } = useParams();
  const [state, setState] = useState<DetailState>({ kind: "loading" });
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    setState({ kind: "loading" });
    fetchCourse(courseId, controller.signal)
      .then((course) => {
        if (alive) setState({ kind: "ready", course });
      })
      .catch((error: unknown) => {
        if (!alive || controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 404) setState({ kind: "missing" });
        else setState({ kind: "error", message: messageOf(error) });
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [courseId, reloadToken]);

  const backLink = (
    <Link to="/courses" className="text-sm font-medium text-slate-700 underline">
      Back to all courses
    </Link>
  );

  if (state.kind === "loading") return <LoadingBlock label="Opening the course…" />;

  if (state.kind === "missing") {
    return (
      <EmptyState titleAs="h1" title="That course is not available" action={backLink}>
        It may have been unpublished, or the link may be mistyped. Every course we run is listed on the courses page.
      </EmptyState>
    );
  }

  if (state.kind === "error") {
    return (
      <ProblemBlock
        title="We could not open the course"
        message={state.message}
        onRetry={() => setReloadToken((token) => token + 1)}
      />
    );
  }

  const { course } = state;
  const lessons = course.modules.reduce((total, module) => total + module.lessons.length, 0);

  return (
    <div>
      <div className="text-sm">{backLink}</div>

      <header className="mt-4 rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center gap-2">
          {course.language && <Badge tone="emerald">{course.language.name}</Badge>}
          <Badge>{course.level}</Badge>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-balance">{course.title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-700">{course.description}</p>
        <p className="mt-4 text-xs text-slate-500">
          {course.modules.length} module{course.modules.length === 1 ? "" : "s"} · {lessons} lesson
          {lessons === 1 ? "" : "s"}
        </p>
        {course.progress && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge tone={course.progress.percent >= 100 ? "emerald" : "slate"}>
              {course.progress.completedLessons} of {course.progress.totalLessons} completed
            </Badge>
            <span className="text-sm font-semibold tabular-nums text-slate-900">{course.progress.percent}%</span>
            <Link to="/dashboard" className="text-xs font-medium text-slate-700 underline">
              See your dashboard
            </Link>
          </div>
        )}
      </header>

      {course.modules.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="This course has no published lessons yet"
            action={
              <Link
                to="/courses"
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
              >
                Browse the other courses
              </Link>
            }
          >
            The course itself is listed, but none of its lessons are published. Choose another course, or come back once
            the lessons are released.
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {course.modules.map((module) => (
            <section key={module.id} className="rounded-lg border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-5 py-3">
                <h2 className="text-base font-semibold">
                  <span className="mr-2 text-slate-500 tabular-nums">{module.orderNumber}.</span>
                  {module.title}
                </h2>
              </div>
              <ol className="divide-y divide-slate-100">
                {module.lessons.map((lesson) => (
                  <li key={lesson.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        <Link
                          to={`/lessons/${encodeURIComponent(lesson.id)}`}
                          className="underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                        >
                          {lesson.title}
                        </Link>
                      </h3>
                      <div className="flex items-center gap-2">
                        {lesson.completed ? (
                          <Badge tone="emerald">Completed</Badge>
                        ) : lesson.status === "in_progress" ? (
                          <Badge>In progress</Badge>
                        ) : null}
                        <span className="text-xs text-slate-500">Lesson {lesson.orderNumber}</span>
                      </div>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{lesson.description}</p>
                    {lesson.objectives.length > 0 && (
                      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
                        {lesson.objectives.map((objective) => (
                          <li key={objective}>{objective}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ))}
          <p className="px-1 text-xs text-slate-500">
            Every lesson opens with its objectives, vocabulary and grammar. Quizzes are added lesson by lesson.
          </p>
        </div>
      )}
    </div>
  );
}
