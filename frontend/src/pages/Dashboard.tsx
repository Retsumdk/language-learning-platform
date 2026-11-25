import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, messageOf } from "../lib/api.js";
import { formatDay, fetchProgress, type ProgressOverview } from "../lib/progress.js";
import { useSession } from "../lib/session.js";
import { Badge, EmptyState, LoadingBlock, ProblemBlock } from "../components/ui.js";

type DashboardState =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "error"; message: string }
  | { kind: "ready"; overview: ProgressOverview };

function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
    >
      <div className="h-full rounded-full bg-slate-900" style={{ width: `${width}%` }} />
    </div>
  );
}

export default function Dashboard() {
  const { user, loading: sessionLoading } = useSession();
  const [state, setState] = useState<DashboardState>({ kind: "loading" });
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (sessionLoading) return;
    if (!user) {
      setState({ kind: "signed-out" });
      return;
    }
    let alive = true;
    const controller = new AbortController();
    setState({ kind: "loading" });
    fetchProgress(controller.signal)
      .then((overview) => {
        if (alive) setState({ kind: "ready", overview });
      })
      .catch((error: unknown) => {
        if (!alive || controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) setState({ kind: "signed-out" });
        else setState({ kind: "error", message: messageOf(error) });
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [user, sessionLoading, reloadToken]);

  if (sessionLoading || state.kind === "loading") return <LoadingBlock label="Adding up your progress…" />;

  if (state.kind === "signed-out") {
    return (
      <EmptyState
        titleAs="h1"
        title="Sign in to see your progress"
        action={
          <Link
            to="/login?next=%2Fdashboard"
            className="inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            Sign in
          </Link>
        }
      >
        Your completed lessons, course percentages and quiz attempts are kept with your account, so they follow you to any
        device.
      </EmptyState>
    );
  }

  if (state.kind === "error") {
    return (
      <ProblemBlock
        title="We could not load your progress"
        message={state.message}
        onRetry={() => setReloadToken((token) => token + 1)}
      />
    );
  }

  const { overview } = state;
  const { track, summary, courses, lessons, attempts } = overview;
  const resume = lessons.find((lesson) => lesson.status === "in_progress") ?? lessons.find((lesson) => lesson.status === "not_started");
  const finishedEverything = lessons.length > 0 && lessons.every((lesson) => lesson.status === "completed");
  const trackName = track.language ? track.language.name : "All courses";

  return (
    <div className="space-y-6">
      <header className="rounded-lg border border-slate-200 bg-white p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{trackName}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Your progress</h1>
        <p className="mt-1 text-sm text-slate-700">
          {overview.learner.firstName ? `${overview.learner.firstName}, you have ` : "You have "}
          completed {track.completedLessons} of {track.totalLessons} lesson{track.totalLessons === 1 ? "" : "s"}
          {track.language ? ` in ${track.language.name}` : ""}.
        </p>
        <div className="mt-4 flex flex-wrap items-baseline gap-3">
          <span className="text-3xl font-semibold tabular-nums">{track.percent}% complete</span>
          {track.inProgressLessons > 0 && <Badge>{track.inProgressLessons} in progress</Badge>}
        </div>
        <div className="mt-3">
          <ProgressBar percent={track.percent} label={`${trackName} completion`} />
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Across every published course: {summary.completedLessons} of {summary.totalLessons} lessons ({summary.percent}%).
        </p>
        <Link to="/review" className="mt-3 inline-block text-sm font-medium text-slate-700 underline">
          Review the words you have learned
        </Link>

        {resume ? (
          <div className="mt-5 rounded-md border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pick up where you left off</p>
            <p className="mt-1 text-sm font-medium text-slate-900">{resume.title}</p>
            <Link
              to={`/lessons/${encodeURIComponent(resume.id)}`}
              className="mt-3 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
            >
              {resume.status === "in_progress" ? "Continue the lesson" : "Start the next lesson"}
            </Link>
          </div>
        ) : finishedEverything ? (
          <p className="mt-5 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            You have finished every published lesson. New lessons appear here as soon as they are released.
          </p>
        ) : null}
      </header>

      <section className="rounded-lg border border-slate-200 bg-white" aria-labelledby="dashboard-courses">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 id="dashboard-courses" className="text-base font-semibold">
            Your courses
          </h2>
        </div>
        {courses.length === 0 ? (
          <p className="px-5 py-4 text-sm text-slate-600">
            No courses are open for enrolment yet. They appear here as soon as they are published.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {courses.map((course) => (
              <li key={course.id} className="px-5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    <Link
                      to={`/courses/${encodeURIComponent(course.id)}`}
                      className="underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                    >
                      {course.title}
                    </Link>
                  </h3>
                  <span className="text-sm font-semibold tabular-nums text-slate-900">{course.percent}%</span>
                </div>
                <div className="mt-2">
                  <ProgressBar percent={course.percent} label={`${course.title} completion`} />
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  {course.totalLessons === 0
                    ? "No published lessons yet."
                    : `${course.completedLessons} of ${course.totalLessons} lessons completed`}
                  {course.language ? ` · ${course.language.name}` : ""} · {course.level}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white" aria-labelledby="dashboard-attempts">
        <div className="flex items-baseline justify-between border-b border-slate-200 px-5 py-3">
          <h2 id="dashboard-attempts" className="text-base font-semibold">
            Recent quiz attempts
          </h2>
          <span className="text-xs text-slate-500">Last {attempts.length} of your attempts</span>
        </div>
        {attempts.length === 0 ? (
          <div className="px-5 py-4">
            <p className="text-sm text-slate-600">You have not taken a quiz yet. Every course lesson ends with one.</p>
            <Link
              to="/courses"
              className="mt-3 inline-block rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              Browse the courses
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-5 py-2 font-semibold">
                    Quiz
                  </th>
                  <th scope="col" className="px-5 py-2 font-semibold">
                    Score
                  </th>
                  <th scope="col" className="px-5 py-2 font-semibold">
                    Result
                  </th>
                  <th scope="col" className="px-5 py-2 font-semibold">
                    Taken
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attempts.map((attempt) => (
                  <tr key={attempt.id}>
                    <td className="px-5 py-3">
                      <Link
                        to={`/quizzes/${encodeURIComponent(attempt.quizId)}`}
                        className="font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                      >
                        {attempt.quizTitle}
                      </Link>
                      <span className="block text-xs text-slate-600">{attempt.lessonTitle}</span>
                    </td>
                    <td className="px-5 py-3 tabular-nums text-slate-900">
                      {attempt.score}%{" "}
                      <span className="text-xs text-slate-500">
                        ({attempt.correct} of {attempt.total})
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      {attempt.passed ? <Badge tone="emerald">Passed</Badge> : <Badge>Not passed</Badge>}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">{formatDay(attempt.completedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
