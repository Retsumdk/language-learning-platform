import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

interface HealthCounts {
  users: number;
  languages: number;
  courses: number;
  modules: number;
  lessons: number;
  vocabulary: number;
  quizzes: number;
  questions: number;
  progress: number;
  attempts: number;
}

interface Health {
  status: string;
  storage: string;
  demoMode: boolean;
  counts: HealthCounts;
  time: string;
}

type LoadState = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; health: Health };

async function loadHealth(): Promise<Health> {
  const response = await fetch("/api/health", { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`The API answered ${response.status}.`);
  const body = (await response.json()) as { data?: Health };
  if (!body.data) throw new Error("The API answered without a data block.");
  return body.data;
}

const COUNT_LABELS: Array<[keyof HealthCounts, string]> = [
  ["languages", "Languages"],
  ["courses", "Courses"],
  ["lessons", "Lessons"],
  ["vocabulary", "Words"],
  ["quizzes", "Quizzes"],
  ["users", "Accounts"]
];

/** The connection panel from the foundation release, kept as its own page so a learner can check the app is alive. */
export default function Status() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  const check = async () => {
    setState({ kind: "loading" });
    try {
      setState({ kind: "ready", health: await loadHealth() });
    } catch (error) {
      setState({ kind: "error", message: error instanceof Error ? error.message : "Unknown error." });
    }
  };

  useEffect(() => {
    void check();
  }, []);

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">Connection status</h1>
      <p className="mt-1 text-sm text-slate-600">
        What the API reports it has loaded. Nothing here is user data — it is a health check for the whole app.
      </p>

      <div className="mt-5 rounded-lg border border-slate-200 bg-white p-5">
        {state.kind === "loading" && (
          <p className="flex items-center gap-2 text-sm text-slate-600" role="status">
            <span className="size-3 animate-pulse rounded-full bg-slate-400" aria-hidden="true" />
            Asking the API what it has loaded…
          </p>
        )}

        {state.kind === "error" && (
          <div role="alert" className="text-sm">
            <p className="font-medium text-red-700">Could not reach the API.</p>
            <p className="mt-1 text-slate-700">{state.message}</p>
            <p className="mt-2 text-slate-600">
              Nothing on this page is broken — the API just did not answer. Check again when it is back up.
            </p>
          </div>
        )}

        {state.kind === "ready" && (
          <>
            <p className="text-sm text-slate-600">
              API {state.health.status} · storage {state.health.storage}
              {state.health.demoMode ? " · demo data" : ""}
            </p>
            {state.health.counts.languages === 0 ? (
              <p className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                No languages are loaded yet. An administrator needs to add one before lessons can appear.
              </p>
            ) : (
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {COUNT_LABELS.map(([key, label]) => (
                  <div key={key} className="rounded-md bg-slate-50 p-3">
                    <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
                    <dd className="text-xl font-semibold tabular-nums">{state.health.counts[key]}</dd>
                  </div>
                ))}
              </dl>
            )}
          </>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void check()}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          Check the connection
        </button>
        <Link to="/courses" className="px-1 py-1.5 text-sm font-medium text-slate-700 underline">
          Browse the courses
        </Link>
      </div>
    </div>
  );
}
