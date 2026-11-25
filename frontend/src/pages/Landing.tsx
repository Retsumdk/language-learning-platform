import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LEVELS, LEARNING_GOALS, fetchLanguages, type Language } from "../lib/catalog.js";
import { useSession } from "../lib/session.js";
import { Badge, EmptyState, LoadingBlock, ProblemBlock } from "../components/ui.js";

export default function Landing() {
  const { user, loading } = useSession();
  const [languages, setLanguages] = useState<Language[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchLanguages()
      .then((rows) => {
        if (!controller.signal.aborted) setLanguages(rows);
      })
      .catch((problem: unknown) => {
        if (controller.signal.aborted) return;
        setError(problem instanceof Error ? problem.message : "The language list did not load.");
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="space-y-10">
      <section className="rounded-2xl border border-slate-200 bg-white p-8">
        <p className="text-sm font-medium uppercase tracking-wide text-slate-500">Learn a language properly</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Short structured lessons in the language you actually want to speak.
        </h1>
        <p className="mt-3 max-w-2xl text-base text-slate-600">
          Choose a language, tell us your level and why you are learning, and SaySo lays out the courses that fit.
          Every lesson has vocabulary, a grammar point and a quiz marked on the server.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {!loading && user ? (
            <Link
              to="/courses"
              className="rounded-md bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
            >
              Browse the courses
            </Link>
          ) : (
            <>
              <Link
                to="/register"
                className="rounded-md bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
              >
                Create an account
              </Link>
              <Link
                to="/login"
                className="rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
              >
                Sign in
              </Link>
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="languages-heading">
        <h2 id="languages-heading" className="text-lg font-semibold">
          Languages open for enrolment
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Levels run from A1 (starting out) to B2 (confident). Courses are written by the SaySo team and shown to you
          only once they are published.
        </p>
        <div className="mt-4">
          {error && <ProblemBlock title="We could not load the languages" message={error} />}
          {!error && languages === null && <LoadingBlock label="Loading the language list" />}
          {!error && languages && languages.length === 0 && (
            <EmptyState title="No languages are open yet">
              An administrator has not published a language. Once one is published it appears here with its courses.
            </EmptyState>
          )}
          {!error && languages && languages.length > 0 && (
            <ul className="grid gap-3 sm:grid-cols-2">
              {languages.map((language) => (
                <li key={language.id} className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-semibold">{language.name}</span>
                    <Badge>{language.code.toUpperCase()}</Badge>
                  </div>
                  <Link
                    to={`/courses?language=${language.code}`}
                    className="mt-3 inline-block text-sm font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                  >
                    See {language.name} courses
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="how-heading" className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 id="how-heading" className="text-lg font-semibold">
          How it works
        </h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-3">
          <li>
            <p className="text-sm font-semibold">1 · Pick your language, level and goal</p>
            <p className="mt-1 text-sm text-slate-600">
              Levels {LEVELS.join(", ")}; goals such as {LEARNING_GOALS.slice(0, 3).join(", ")}.
            </p>
          </li>
          <li>
            <p className="text-sm font-semibold">2 · Work through the lessons</p>
            <p className="mt-1 text-sm text-slate-600">
              Each lesson lists its objectives, vocabulary and one grammar point, in a fixed order.
            </p>
          </li>
          <li>
            <p className="text-sm font-semibold">3 · Check yourself with a quiz</p>
            <p className="mt-1 text-sm text-slate-600">
              Quizzes are scored on the server, so the result you see is the result the platform stored.
            </p>
          </li>
        </ol>
      </section>
    </div>
  );
}
