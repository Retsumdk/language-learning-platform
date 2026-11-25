import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { LEVELS, fetchCourses, fetchLanguages, fetchPreferences, type CourseSummary, type Language } from "../lib/catalog.js";
import { useSession } from "../lib/session.js";
import { Badge, EmptyState, LoadingBlock, ProblemBlock, SelectField } from "../components/ui.js";

type ListState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; courses: CourseSummary[]; languageName: string | null };

export default function Courses() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const { user, loading: sessionLoading } = useSession();
  const language = params.get("language") ?? "";
  const level = params.get("level") ?? "";
  const saved = Boolean((location.state as { saved?: boolean } | null)?.saved);

  const [languages, setLanguages] = useState<Language[] | null>(null);
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [reloadToken, setReloadToken] = useState(0);
  // A returning learner lands on their own language and level instead of the whole catalogue.
  const [prefilled, setPrefilled] = useState(false);

  useEffect(() => {
    if (sessionLoading) return;
    if (!user || language || level) {
      setPrefilled(true);
      return;
    }
    let alive = true;
    fetchPreferences()
      .then((rows) => {
        if (!alive) return;
        const first = rows.find((row) => row.isPrimary) ?? rows[0];
        if (first?.language) {
          const next = new URLSearchParams();
          next.set("language", first.language.code);
          next.set("level", first.proficiencyLevel);
          setParams(next, { replace: true });
        } else {
          setPrefilled(true);
        }
      })
      .catch(() => {
        if (alive) setPrefilled(true);
      });
    return () => {
      alive = false;
    };
  }, [user, sessionLoading, language, level, setParams]);

  useEffect(() => {
    let alive = true;
    fetchLanguages()
      .then((rows) => {
        if (alive) setLanguages(rows);
      })
      .catch(() => {
        // The filter still works without the list; the select simply offers "All languages" only.
        if (alive) setLanguages([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!prefilled) return;
    let alive = true;
    const controller = new AbortController();
    setList({ kind: "loading" });
    fetchCourses({ language: language || undefined, level: level || undefined }, controller.signal)
      .then((data) => {
        if (alive) setList({ kind: "ready", courses: data.courses, languageName: data.filters.language?.name ?? null });
      })
      .catch((error) => {
        if (!alive || controller.signal.aborted) return;
        setList({ kind: "error", message: error instanceof Error ? error.message : "Unknown error." });
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [language, level, reloadToken, prefilled]);

  const setFilter = useCallback(
    (key: "language" | "level", value: string) => {
      const next = new URLSearchParams(params);
      if (value) next.set(key, value);
      else next.delete(key);
      setParams(next, { replace: true });
    },
    [params, setParams]
  );

  const clearFilters = () => setParams(new URLSearchParams(), { replace: true });
  const filtering = Boolean(language || level);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Courses</h1>
          <p className="mt-1 text-sm text-slate-600">
            {filtering
              ? `Showing ${level ? `level ${level}` : "every level"}${language ? ` courses in ${languageName(languages, language) ?? language}` : ""}.`
              : "Every published course, newest curriculum first by level."}
          </p>
        </div>
        <Link to="/onboarding" className="text-sm font-medium text-slate-700 underline">
          Choose your language and level
        </Link>
      </div>

      <div className="mt-5 grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <SelectField label="Language" value={language} onChange={(event) => setFilter("language", event.target.value)}>
          <option value="">All languages</option>
          {(languages ?? []).map((row) => (
            <option key={row.id} value={row.code}>
              {row.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Level" value={level} onChange={(event) => setFilter("level", event.target.value)}>
          <option value="">All levels</option>
          {LEVELS.map((row) => (
            <option key={row} value={row}>
              {row}
            </option>
          ))}
        </SelectField>
        <button
          type="button"
          onClick={clearFilters}
          disabled={!filtering}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 disabled:cursor-not-allowed disabled:text-slate-600"
        >
          Clear filters
        </button>
      </div>

      {saved && (
        <p role="status" className="mt-5 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          Your language, level and goal are saved. Here are the courses that match — change the filters any time.
        </p>
      )}

      <div className="mt-6">
        {(!prefilled || list.kind === "loading") && <LoadingBlock label="Loading the courses…" />}

        {prefilled && list.kind === "error" && (
          <ProblemBlock
            title="We could not load the courses"
            message={list.message}
            onRetry={() => setReloadToken((token) => token + 1)}
          />
        )}

        {prefilled && list.kind === "ready" &&
          (list.courses.length === 0 ? (
            <EmptyState
              title={filtering ? "No course matches that combination" : "No courses are published yet"}
              action={
                filtering ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                  >
                    Show every course
                  </button>
                ) : (
                  <Link to="/" className="text-sm font-medium underline">
                    Back to the home page
                  </Link>
                )
              }
            >
              {filtering
                ? "Nothing is published for that language and level yet. Try another level, or clear the filters to see everything on offer."
                : "An administrator has not published a course yet. Once one is published it appears here."}
            </EmptyState>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {list.courses.map((course) => (
                <li key={course.id} className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    {course.language && <Badge tone="emerald">{course.language.name}</Badge>}
                    <Badge>{course.level}</Badge>
                  </div>
                  <h2 className="mt-2 text-lg font-semibold">
                    <Link to={`/courses/${course.id}`} className="hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900">
                      {course.title}
                    </Link>
                  </h2>
                  <p className="mt-1 line-clamp-3 text-sm text-slate-600">{course.description}</p>
                  <p className="mt-3 text-xs text-slate-500">
                    {course.moduleCount} module{course.moduleCount === 1 ? "" : "s"} · {course.lessonCount} lesson
                    {course.lessonCount === 1 ? "" : "s"}
                  </p>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </div>
  );
}

function languageName(languages: Language[] | null, reference: string): string | null {
  if (!languages) return null;
  const match = languages.find((row) => row.code === reference.toLowerCase() || row.id === reference);
  return match ? match.name : null;
}
