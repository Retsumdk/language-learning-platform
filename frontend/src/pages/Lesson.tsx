import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchLesson, type LessonDetail as LessonData } from "../lib/lessons.js";
import { ApiError, messageOf } from "../lib/api.js";
import { completeLesson, formatDay, startLesson, type LessonStatus } from "../lib/progress.js";
import { useSession } from "../lib/session.js";
import { Badge, EmptyState, LoadingBlock, PrimaryButton, ProblemBlock } from "../components/ui.js";

type LessonState =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error"; message: string }
  | { kind: "ready"; lesson: LessonData };

function VocabularyList({ items }: { items: LessonData["vocabulary"] }) {
  if (items.length === 0) {
    return (
      <p className="px-5 py-4 text-sm text-slate-600">
        This lesson has no vocabulary list yet. The reading above is the whole lesson.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((item) => (
        <li key={item.id} className="px-5 py-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-base font-semibold text-slate-900">{item.word}</span>
            <span className="text-sm text-slate-700">{item.translation}</span>
            {item.pronunciationUrl && (
              <a
                href={item.pronunciationUrl}
                className="text-xs font-medium text-slate-700 underline"
                target="_blank"
                rel="noreferrer"
              >
                Listen
              </a>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">{item.definition}</p>
          {item.example && (
            <p className="mt-1 text-sm italic text-slate-700">
              <span className="not-italic text-slate-500">Example: </span>
              {item.example}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function Lesson() {
  const { lessonId = "" } = useParams();
  const { user } = useSession();
  const [state, setState] = useState<LessonState>({ kind: "loading" });
  const [reloadToken, setReloadToken] = useState(0);
  const [saved, setSaved] = useState<{ status: LessonStatus; completedAt: string | null } | null>(null);
  const [coursePercent, setCoursePercent] = useState<number | null>(null);
  const [completing, setCompleting] = useState(false);
  const [completeProblem, setCompleteProblem] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    setState({ kind: "loading" });
    fetchLesson(lessonId, controller.signal)
      .then((lesson) => {
        if (alive) setState({ kind: "ready", lesson });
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
  }, [lessonId, reloadToken]);

  const readyLessonId = state.kind === "ready" ? state.lesson.id : null;

  // Opening a lesson records that it is under way, so the dashboard can offer it back. Best effort:
  // the reading renders whether or not the write lands.
  useEffect(() => {
    if (!user || !readyLessonId) return;
    void startLesson(readyLessonId);
  }, [user, readyLessonId]);

  useEffect(() => {
    setSaved(null);
    setCoursePercent(null);
    setCompleteProblem(null);
  }, [lessonId]);

  if (state.kind === "loading") return <LoadingBlock label="Opening the lesson…" />;

  if (state.kind === "missing") {
    return (
      <EmptyState
        titleAs="h1"
        title="That lesson is not available"
        action={
          <Link
            to="/courses"
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            Browse the courses
          </Link>
        }
      >
        It may not be published yet, or the link may be mistyped. The course page lists every lesson that is open.
      </EmptyState>
    );
  }

  if (state.kind === "error") {
    return (
      <ProblemBlock
        title="We could not open the lesson"
        message={state.message}
        onRetry={() => setReloadToken((token) => token + 1)}
      />
    );
  }

  const { lesson } = state;
  const status: LessonStatus = saved?.status ?? lesson.progress?.status ?? "not_started";
  const completedAt = saved?.completedAt ?? lesson.progress?.completedAt ?? null;

  async function markComplete() {
    setCompleting(true);
    setCompleteProblem(null);
    try {
      const result = await completeLesson(lesson.id);
      setSaved({ status: result.progress.status, completedAt: result.progress.completedAt });
      setCoursePercent(result.course.percent);
    } catch (error) {
      setCompleteProblem(messageOf(error));
    } finally {
      setCompleting(false);
    }
  }

  const courseLink = (
    <Link to={`/courses/${encodeURIComponent(lesson.course.id)}`} className="text-sm font-medium text-slate-700 underline">
      Back to {lesson.course.title}
    </Link>
  );

  return (
    <div>
      <div className="text-sm">{courseLink}</div>

      <header className="mt-4 rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center gap-2">
          {lesson.course.language && <Badge tone="emerald">{lesson.course.language.name}</Badge>}
          <Badge>{lesson.course.level}</Badge>
          {lesson.module && <Badge>{lesson.module.title}</Badge>}
          <span className="text-xs text-slate-500">
            Lesson {lesson.navigation.position} of {lesson.navigation.total}
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-balance">{lesson.title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-700">{lesson.description}</p>
        {lesson.objectives.length > 0 && (
          <div className="mt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">By the end of this lesson</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
              {lesson.objectives.map((objective) => (
                <li key={objective}>{objective}</li>
              ))}
            </ul>
          </div>
        )}
      </header>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white" aria-labelledby="lesson-reading">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 id="lesson-reading" className="text-base font-semibold">
            Reading
          </h2>
        </div>
        <div className="px-5 py-4">
          {lesson.content.trim() ? (
            <p className="max-w-3xl text-sm leading-6 text-slate-800 whitespace-pre-line">{lesson.content}</p>
          ) : (
            <p className="text-sm text-slate-600">This lesson has no reading text. Start with the vocabulary below.</p>
          )}
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white" aria-labelledby="lesson-vocabulary">
        <div className="flex items-baseline justify-between border-b border-slate-200 px-5 py-3">
          <h2 id="lesson-vocabulary" className="text-base font-semibold">
            Vocabulary
          </h2>
          <span className="text-xs text-slate-500">
            {lesson.vocabulary.length} word{lesson.vocabulary.length === 1 ? "" : "s"}
          </span>
        </div>
        <VocabularyList items={lesson.vocabulary} />
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white" aria-labelledby="lesson-grammar">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 id="lesson-grammar" className="text-base font-semibold">
            Grammar
          </h2>
        </div>
        {lesson.grammar.length === 0 ? (
          <p className="px-5 py-4 text-sm text-slate-600">
            This lesson has no grammar notes. The vocabulary above is the whole lesson.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {lesson.grammar.map((topic) => (
              <article key={topic.id} className="px-5 py-4">
                <h3 className="text-sm font-semibold text-slate-900">{topic.title}</h3>
                <p className="mt-1 text-sm text-slate-700">{topic.explanation}</p>
                {topic.rules.length > 0 && (
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
                    {topic.rules.map((rule) => (
                      <li key={rule}>{rule}</li>
                    ))}
                  </ul>
                )}
                {topic.examples.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Examples</p>
                    <ul className="mt-1 space-y-1 text-sm italic text-slate-800">
                      {topic.examples.map((example) => (
                        <li key={example}>{example}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white px-5 py-4" aria-labelledby="lesson-quiz">
        <h2 id="lesson-quiz" className="text-base font-semibold">
          Check your understanding
        </h2>
        {lesson.quiz ? (
          <div className="mt-1">
            <p className="text-sm text-slate-700">
              {lesson.quiz.questionCount} question{lesson.quiz.questionCount === 1 ? "" : "s"} · pass mark{" "}
              {lesson.quiz.passingScore}%. It is marked as soon as you submit, and every attempt is kept.
            </p>
            <Link
              to={`/quizzes/${encodeURIComponent(lesson.quiz.id)}`}
              className="mt-3 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
            >
              Start the quiz
            </Link>
          </div>
        ) : (
          <p className="mt-1 text-sm text-slate-700">This lesson has no quiz.</p>
        )}
        {lesson.completionCriteria && <p className="mt-2 text-xs text-slate-500">{lesson.completionCriteria}</p>}
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white px-5 py-4" aria-labelledby="lesson-progress">
        <h2 id="lesson-progress" className="text-base font-semibold">
          Your progress
        </h2>
        {!user ? (
          <p className="mt-1 text-sm text-slate-700">
            <Link
              to={`/login?next=${encodeURIComponent(`/lessons/${lesson.id}`)}`}
              className="font-medium underline"
            >
              Sign in
            </Link>{" "}
            to keep this lesson, and your percentage for {lesson.course.title}, with your account.
          </p>
        ) : status === "completed" ? (
          <div className="mt-1">
            <Badge tone="emerald">Completed{completedAt ? ` on ${formatDay(completedAt)}` : ""}</Badge>
            <p className="mt-2 text-sm text-slate-700">
              {coursePercent === null
                ? `${lesson.course.title} counts this lesson as finished.`
                : `Saved. ${lesson.course.title} is ${coursePercent}% complete.`}
            </p>
            <Link to="/dashboard" className="mt-2 inline-block text-sm font-medium text-slate-700 underline">
              See your dashboard
            </Link>
          </div>
        ) : (
          <div className="mt-1">
            <p className="text-sm text-slate-700">
              {lesson.completionCriteria || "Mark the lesson complete once you have worked through the reading, vocabulary and grammar."}
            </p>
            <div className="mt-3">
              <PrimaryButton type="button" busy={completing} onClick={() => void markComplete()}>
                {completing ? "Saving…" : "Mark lesson complete"}
              </PrimaryButton>
            </div>
            {completeProblem && (
              <p role="alert" className="mt-2 text-sm font-medium text-red-700">
                {completeProblem}
              </p>
            )}
          </div>
        )}
      </section>

      <nav className="mt-6 flex flex-wrap items-center justify-between gap-3" aria-label="Lesson navigation">
        {lesson.navigation.previous ? (
          <Link
            to={`/lessons/${encodeURIComponent(lesson.navigation.previous.id)}`}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            ← Previous: {lesson.navigation.previous.title}
          </Link>
        ) : (
          <span className="text-sm text-slate-500">This is the first lesson in the course.</span>
        )}
        {lesson.navigation.next ? (
          <Link
            to={`/lessons/${encodeURIComponent(lesson.navigation.next.id)}`}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            Next: {lesson.navigation.next.title} →
          </Link>
        ) : (
          <span className="text-sm text-slate-500">This is the last lesson in the course.</span>
        )}
      </nav>
    </div>
  );
}
