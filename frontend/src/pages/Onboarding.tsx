import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ApiError } from "../lib/api.js";
import {
  GOAL_HINTS,
  LEVEL_HINTS,
  LEVELS,
  fetchLanguages,
  fetchPreferences,
  savePreference,
  type Language,
  type LearningGoal,
  type Level
} from "../lib/catalog.js";
import { useSession } from "../lib/session.js";
import { EmptyState, FormProblem, LoadingBlock, PrimaryButton, Spinner } from "../components/ui.js";

type Step = 1 | 2 | 3;

const STEP_TITLES: Record<Step, string> = {
  1: "Which language are you learning?",
  2: "How much do you know already?",
  3: "Why are you learning it?"
};

export default function Onboarding() {
  const { user, loading: sessionLoading, refresh } = useSession();
  const navigate = useNavigate();

  const [languages, setLanguages] = useState<Language[] | null>(null);
  const [loadProblem, setLoadProblem] = useState<string | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [languageCode, setLanguageCode] = useState("");
  const [level, setLevel] = useState<Level | "">("");
  const [goal, setGoal] = useState<LearningGoal | "">("");
  const [existing, setExisting] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (sessionLoading || !user) return;
    let alive = true;
    setLoadProblem(null);
    Promise.all([fetchLanguages(), fetchPreferences()])
      .then(([languageRows, preferenceRows]) => {
        if (!alive) return;
        setLanguages(languageRows);
        const first = preferenceRows.find((row) => row.isPrimary) ?? preferenceRows[0];
        if (first) {
          setExisting(
            `${first.language?.name ?? first.languageId} · ${first.proficiencyLevel} · ${first.learningGoal}`
          );
          setLanguageCode(first.language?.code ?? first.languageId);
          setLevel(first.proficiencyLevel);
          setGoal(first.learningGoal);
        }
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setLoadProblem(error instanceof Error ? error.message : "We could not load the languages.");
      });
    return () => {
      alive = false;
    };
  }, [sessionLoading, user, reloadToken]);

  const chosen = useMemo(
    () => (languages ?? []).find((row) => row.code === languageCode) ?? null,
    [languages, languageCode]
  );

  if (sessionLoading) {
    return <LoadingBlock label="Checking your session…" />;
  }

  if (!user) {
    return <Navigate to="/login?next=%2Fonboarding" replace />;
  }

  if (loadProblem) {
    return (
      <div className="mx-auto max-w-xl">
        <FormProblem message={loadProblem} />
        <button
          type="button"
          onClick={() => setReloadToken((token) => token + 1)}
          className="mt-3 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          Try again
        </button>
      </div>
    );
  }

  if (languages === null) {
    return <LoadingBlock label="Loading the languages open for enrolment…" />;
  }

  if (languages.length === 0) {
    return (
      <div className="mx-auto max-w-xl">
        <EmptyState
          titleAs="h1"
          title="No language is open for enrolment yet"
          action={
            <Link to="/courses" className="text-sm font-medium underline">
              Browse the courses instead
            </Link>
          }
        >
          An administrator has not published a language. Once one is published you can choose it here.
        </EmptyState>
      </div>
    );
  }

  const submit = async () => {
    if (!chosen || !level || !goal) return;
    setSaving(true);
    setProblem(null);
    try {
      await savePreference({ languageId: chosen.code, proficiencyLevel: level, learningGoal: goal });
      void refresh();
      navigate(`/courses?language=${encodeURIComponent(chosen.code)}&level=${level}`, { state: { saved: true } });
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : "We could not save that. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const next = () => {
    if (step === 1 && languageCode) setStep(2);
    else if (step === 2 && level) setStep(3);
  };

  return (
    <div className="mx-auto max-w-xl">
      <p className="text-sm font-medium text-slate-500">Step {step} of 3</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{STEP_TITLES[step]}</h1>
      <p className="mt-1 text-sm text-slate-600">
        {step === 1 && "We use this to show you the right courses first."}
        {step === 2 && "Be honest: a comfortable level is more useful than an ambitious one."}
        {step === 3 && "This changes the vocabulary and examples in the courses we put first."}
      </p>

      {existing && (
        <p className="mt-4 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">
          You are already set to {existing}. Saving again replaces it.
        </p>
      )}

      {problem && (
        <div className="mt-4">
          <FormProblem message={problem} />
        </div>
      )}

      <form
        className="mt-6 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (step === 3) void submit();
          else next();
        }}
      >
        {step === 1 && (
          <fieldset className="space-y-2">
            <legend className="sr-only">Language</legend>
            {languages.map((row) => (
              <label
                key={row.id}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm ${
                  languageCode === row.code ? "border-slate-900 bg-white" : "border-slate-200 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="language"
                  value={row.code}
                  checked={languageCode === row.code}
                  onChange={() => setLanguageCode(row.code)}
                  className="size-4"
                />
                <span className="font-medium text-slate-900">{row.name}</span>
                <span className="ml-auto text-xs uppercase tracking-wide text-slate-500">{row.code}</span>
              </label>
            ))}
          </fieldset>
        )}

        {step === 2 && (
          <fieldset className="space-y-2">
            <legend className="sr-only">Level</legend>
            {LEVELS.map((row) => (
              <label
                key={row}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${
                  level === row ? "border-slate-900 bg-white" : "border-slate-200 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="level"
                  value={row}
                  checked={level === row}
                  onChange={() => setLevel(row)}
                  className="mt-0.5 size-4"
                />
                <span>
                  <span className="font-medium text-slate-900">{row}</span>
                  <span className="mt-0.5 block text-slate-600">{LEVEL_HINTS[row]}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}

        {step === 3 && (
          <fieldset className="space-y-2">
            <legend className="sr-only">Goal</legend>
            {(Object.keys(GOAL_HINTS) as LearningGoal[]).map((row) => (
              <label
                key={row}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${
                  goal === row ? "border-slate-900 bg-white" : "border-slate-200 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="goal"
                  value={row}
                  checked={goal === row}
                  onChange={() => setGoal(row)}
                  className="mt-0.5 size-4"
                />
                <span>
                  <span className="font-medium text-slate-900">{row}</span>
                  <span className="mt-0.5 block text-slate-600">{GOAL_HINTS[row]}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}

        <div className="flex items-center gap-3 pt-2">
          {step !== 1 && (
            <button
              type="button"
              onClick={() => setStep((current) => (current === 3 ? 2 : 1))}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              Back
            </button>
          )}
          {step === 3 ? (
            <PrimaryButton busy={saving} disabled={!goal}>
              {saving ? "Saving…" : "Save and see my courses"}
            </PrimaryButton>
          ) : (
            <PrimaryButton disabled={step === 1 ? !languageCode : !level}>
              {step === 1 && !chosen ? "Choose a language to continue" : "Next"}
            </PrimaryButton>
          )}
          {saving && <Spinner label="Saving your choice" />}
        </div>
      </form>
    </div>
  );
}
