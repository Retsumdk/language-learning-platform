import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  answeredCount,
  fetchQuiz,
  fetchQuizResults,
  formatAttemptTime,
  submitQuiz,
  type AnswerDraft,
  type AttemptSummary,
  type QuizDetail,
  type QuizQuestion,
  type SubmitResult
} from "../lib/quizzes.js";
import { ApiError, messageOf } from "../lib/api.js";
import { useSession } from "../lib/session.js";
import { Badge, EmptyState, LoadingBlock, ProblemBlock } from "../components/ui.js";

type LoadState =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error"; message: string }
  | { kind: "ready"; quiz: QuizDetail };

const TYPE_LABEL: Record<QuizQuestion["questionType"], string> = {
  multiple_choice: "Choose one",
  true_false: "True or false",
  fill_blank: "Fill in the blank",
  matching: "Match the pair"
};

const optionText = (question: QuizQuestion, answerId: string | undefined): string | null => {
  if (!answerId) return null;
  return question.options.find((option) => option.id === answerId)?.text ?? null;
};

function QuestionField({
  question,
  index,
  draft,
  disabled,
  onChange
}: {
  question: QuizQuestion;
  index: number;
  draft: AnswerDraft | undefined;
  disabled: boolean;
  onChange: (next: AnswerDraft) => void;
}) {
  const inputName = `question-${question.id}`;

  if (question.questionType === "fill_blank") {
    return (
      <fieldset className="px-5 py-4">
        <legend className="text-sm font-medium text-slate-900">
          {index + 1}. {question.questionText}
        </legend>
        <p className="mt-1 text-xs text-slate-500">{TYPE_LABEL[question.questionType]}</p>
        <label htmlFor={inputName} className="mt-2 block text-xs text-slate-500">
          Type your answer
        </label>
        <input
          id={inputName}
          name={inputName}
          type="text"
          autoComplete="off"
          disabled={disabled}
          value={draft?.value ?? ""}
          onChange={(event) => onChange({ value: event.target.value })}
          className="mt-1 w-full max-w-sm rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 disabled:bg-slate-100"
        />
      </fieldset>
    );
  }

  return (
    <fieldset className="px-5 py-4">
      <legend className="text-sm font-medium text-slate-900">
        {index + 1}. {question.questionText}
      </legend>
      <p className="mt-1 text-xs text-slate-500">{TYPE_LABEL[question.questionType]}</p>
      <div className="mt-2 space-y-2">
        {question.options.map((option) => (
          <label
            key={option.id}
            className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
          >
            <input
              type="radio"
              name={inputName}
              value={option.id}
              checked={draft?.answerId === option.id}
              disabled={disabled}
              onChange={() => onChange({ answerId: option.id })}
              className="size-4 focus-visible:ring-2 focus-visible:ring-slate-900"
            />
            <span className="text-slate-800">{option.text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ResultPanel({
  quiz,
  outcome,
  onRetry
}: {
  quiz: QuizDetail;
  outcome: SubmitResult;
  onRetry: () => void;
}) {
  const { result } = outcome;
  return (
    <section
      aria-labelledby="quiz-result"
      className={`rounded-lg border p-5 ${result.passed ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}
    >
      <h2 id="quiz-result" className="text-base font-semibold text-slate-900">
        {result.passed ? "You passed" : "Not passed yet"}
      </h2>
      <p className="mt-1 text-sm text-slate-800">
        {result.score}% · {result.correct} of {result.total} correct · pass mark {quiz.passingScore}%
      </p>
      <p className="mt-1 text-xs text-slate-600">
        Attempt {outcome.attemptNumber}. Your best score so far is {outcome.bestScore}%.
      </p>

      <ol className="mt-4 space-y-3">
        {quiz.questions.map((question, index) => {
          const graded = result.answers.find((answer) => answer.questionId === question.id);
          const given = graded?.given ?? null;
          const givenText =
            question.questionType === "fill_blank"
              ? given
              : optionText(question, given ?? undefined);
          return (
            <li key={question.id} className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
              <p className="font-medium text-slate-900">
                {index + 1}. {question.questionText}
              </p>
              <p className={graded?.correct ? "mt-1 text-emerald-800" : "mt-1 text-red-800"}>
                {graded?.correct ? "Correct" : "Incorrect"}
                {givenText ? ` · your answer: ${givenText}` : " · you did not answer this one"}
              </p>
              {!graded?.correct && graded && graded.expected.length > 0 && (
                <p className="mt-1 text-xs text-slate-600">Correct answer: {graded.expected.join(" or ")}</p>
              )}
            </li>
          );
        })}
      </ol>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onRetry}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
        >
          Try the quiz again
        </button>
        <Link
          to={`/lessons/${encodeURIComponent(quiz.lesson.id)}`}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          Back to the lesson
        </Link>
      </div>
    </section>
  );
}

function HistoryList({ attempts }: { attempts: AttemptSummary[] }) {
  if (attempts.length === 0) {
    return <p className="mt-1 text-sm text-slate-600">You have not taken this quiz yet. Your attempts will appear here.</p>;
  }
  return (
    <ul className="mt-2 divide-y divide-slate-100">
      {attempts.map((attempt) => (
        <li key={attempt.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
          <span className="text-slate-700">{formatAttemptTime(attempt.completedAt)}</span>
          <span className="flex items-center gap-2">
            <span className="font-medium text-slate-900">{attempt.score}%</span>
            <span className="text-xs text-slate-500">
              {attempt.correct} of {attempt.total}
            </span>
            <Badge tone={attempt.passed ? "emerald" : "slate"}>{attempt.passed ? "Passed" : "Not passed"}</Badge>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function Quiz() {
  const { quizId = "" } = useParams();
  const { user } = useSession();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [reloadToken, setReloadToken] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, AnswerDraft>>({});
  const [outcome, setOutcome] = useState<SubmitResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<AttemptSummary[]>([]);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    setState({ kind: "loading" });
    fetchQuiz(quizId, controller.signal)
      .then((quiz) => {
        if (alive) setState({ kind: "ready", quiz });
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
  }, [quizId, reloadToken]);

  useEffect(() => {
    if (!user) {
      setHistory([]);
      return;
    }
    let alive = true;
    const controller = new AbortController();
    fetchQuizResults(quizId, controller.signal)
      .then((data) => {
        if (alive) setHistory(data.attempts);
      })
      .catch(() => {
        // A missing or unreachable history never blocks taking the quiz; the form below still works.
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [quizId, user]);

  if (state.kind === "loading") return <LoadingBlock label="Opening the quiz…" />;

  if (state.kind === "missing") {
    return (
      <EmptyState
        titleAs="h1"
        title="That quiz is not available"
        action={
          <Link
            to="/courses"
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            Browse the courses
          </Link>
        }
      >
        It may not be published yet, or the link may be mistyped. Open the lesson to reach its quiz.
      </EmptyState>
    );
  }

  if (state.kind === "error") {
    return (
      <ProblemBlock
        title="We could not open the quiz"
        message={state.message}
        onRetry={() => setReloadToken((token) => token + 1)}
      />
    );
  }

  const { quiz } = state;
  const answered = answeredCount(quiz.questions, drafts);

  const submit = async () => {
    setNotice(null);
    setSubmitError(null);
    if (answered < quiz.questionCount) {
      setNotice(`Answer all ${quiz.questionCount} questions before submitting — ${quiz.questionCount - answered} left.`);
      return;
    }
    setSubmitting(true);
    try {
      const payload = quiz.questions.map((question) => ({ questionId: question.id, ...drafts[question.id] }));
      const result = await submitQuiz(quiz.id, payload);
      setOutcome(result);
      setHistory((current) => [result.attempt, ...current]);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setNeedsSignIn(true);
      else setSubmitError(messageOf(error));
    } finally {
      setSubmitting(false);
    }
  };

  const retry = () => {
    setDrafts({});
    setOutcome(null);
    setNotice(null);
    setSubmitError(null);
  };

  return (
    <div>
      <div className="text-sm">
        <Link to={`/lessons/${encodeURIComponent(quiz.lesson.id)}`} className="font-medium text-slate-700 underline">
          Back to {quiz.lesson.title}
        </Link>
      </div>

      <header className="mt-4 rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Quiz</Badge>
          <span className="text-xs text-slate-500">
            {quiz.questionCount} question{quiz.questionCount === 1 ? "" : "s"} · {quiz.totalPoints} point
            {quiz.totalPoints === 1 ? "" : "s"} · pass mark {quiz.passingScore}%
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-balance">{quiz.title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-700">
          {quiz.course.title} · marked on the server as soon as you submit. You can take it as often as you like; every
          attempt is kept in your history.
        </p>
      </header>

      {quiz.questions.length === 0 ? (
        <div className="mt-6">
          <EmptyState titleAs="h1" title="This quiz has no questions yet" action={<Link to={`/lessons/${encodeURIComponent(quiz.lesson.id)}`} className="text-sm font-medium text-slate-700 underline">Back to the lesson</Link>}>
            The lesson is still readable; the questions arrive when the teacher adds them.
          </EmptyState>
        </div>
      ) : outcome ? (
        <div className="mt-6 space-y-6">
          <ResultPanel quiz={quiz} outcome={outcome} onRetry={retry} />
          <section className="rounded-lg border border-slate-200 bg-white px-5 py-4" aria-labelledby="quiz-history">
            <h2 id="quiz-history" className="text-base font-semibold">
              Your attempts
            </h2>
            <HistoryList attempts={history} />
          </section>
        </div>
      ) : (
        <>
          <form
            className="mt-6 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            {quiz.questions.map((question, index) => (
              <QuestionField
                key={question.id}
                question={question}
                index={index}
                draft={drafts[question.id]}
                disabled={submitting}
                onChange={(next) => {
                  setDrafts((current) => ({ ...current, [question.id]: next }));
                  // The "answer everything first" notice is about the count; the moment it changes
                  // the sentence stops being true, so it goes with the count instead of waiting for
                  // the next submit (D-103).
                  setNotice(null);
                }}
              />
            ))}
            <div className="px-5 py-4">
              {notice && (
                <p
                  role="status"
                  aria-live="polite"
                  aria-atomic="true"
                  className="mb-3 text-sm font-medium text-amber-800"
                >
                  {notice}
                </p>
              )}
              {submitError && (
                <p role="alert" className="mb-3 text-sm font-medium text-red-800">
                  {submitError}
                </p>
              )}
              {needsSignIn ? (
                <p role="alert" className="text-sm text-slate-800">
                  Your answers are ready, but marking needs an account so the attempt can be saved.{" "}
                  <Link
                    to={`/login?next=${encodeURIComponent(`/quizzes/${quiz.id}`)}`}
                    className="font-medium underline"
                  >
                    Sign in
                  </Link>{" "}
                  or{" "}
                  <Link to="/register" className="font-medium underline">
                    create one
                  </Link>
                  , then come back to this page.
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:bg-slate-300 disabled:text-slate-700"
                  >
                    {submitting ? "Marking…" : "Submit answers"}
                  </button>
                  <span className="text-xs text-slate-500">
                    {answered} of {quiz.questionCount} answered
                  </span>
                </div>
              )}
            </div>
          </form>

          <section className="mt-6 rounded-lg border border-slate-200 bg-white px-5 py-4" aria-labelledby="quiz-history">
            <h2 id="quiz-history" className="text-base font-semibold">
              Your attempts
            </h2>
            {user ? (
              <HistoryList attempts={history} />
            ) : (
              <p className="mt-1 text-sm text-slate-600">
                Sign in to keep a record of every attempt and see your best score.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
