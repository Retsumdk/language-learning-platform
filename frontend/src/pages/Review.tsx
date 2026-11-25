import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, messageOf } from "../lib/api.js";
import { fetchReviewDeck, type ReviewDeck } from "../lib/progress.js";
import { useSession } from "../lib/session.js";
import { Badge, EmptyState, LoadingBlock, PrimaryButton, ProblemBlock } from "../components/ui.js";

type ReviewState =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "error"; message: string }
  | { kind: "ready"; deck: ReviewDeck };

export default function Review() {
  const { user, loading: sessionLoading } = useSession();
  const [state, setState] = useState<ReviewState>({ kind: "loading" });
  const [reloadToken, setReloadToken] = useState(0);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (sessionLoading) return;
    if (!user) {
      setState({ kind: "signed-out" });
      return;
    }
    let alive = true;
    const controller = new AbortController();
    setState({ kind: "loading" });
    fetchReviewDeck(controller.signal)
      .then((deck) => {
        if (!alive) return;
        setIndex(0);
        setRevealed(false);
        setState({ kind: "ready", deck });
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

  if (sessionLoading || state.kind === "loading") return <LoadingBlock label="Gathering the words you have met…" />;

  if (state.kind === "signed-out") {
    return (
      <EmptyState
        titleAs="h1"
        title="Sign in to review your words"
        action={
          <Link
            to="/login?next=%2Freview"
            className="inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            Sign in
          </Link>
        }
      >
        Your review deck is built from the lessons you have finished, so it follows your account rather than this browser.
      </EmptyState>
    );
  }

  if (state.kind === "error") {
    return (
      <ProblemBlock
        title="We could not build your review deck"
        message={state.message}
        onRetry={() => setReloadToken((token) => token + 1)}
      />
    );
  }

  const { deck } = state;

  if (deck.cards.length === 0) {
    return (
      <EmptyState
        titleAs="h1"
        title="Nothing to review yet"
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link
              to="/courses"
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
            >
              Browse the courses
            </Link>
            <Link
              to="/dashboard"
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              See your progress
            </Link>
          </div>
        }
      >
        Open a lesson and work through its vocabulary. The words from every lesson you start appear here, and finishing a
        lesson puts its words at the front of the deck.
      </EmptyState>
    );
  }

  const card = deck.cards[index] ?? deck.cards[0];
  const position = index + 1;
  const sourceLine =
    deck.source === "completed"
      ? `Words from the ${deck.lessons} lesson${deck.lessons === 1 ? "" : "s"} you have finished.`
      : `Words from the ${deck.lessons} lesson${deck.lessons === 1 ? "" : "s"} you have started.`;

  function next() {
    setIndex((current) => (current + 1) % deck.cards.length);
    setRevealed(false);
  }

  return (
    <div>
      <header className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="emerald">{card.course.title}</Badge>
          <Badge>{card.lesson.title}</Badge>
          <span className="text-xs text-slate-500">
            Word {position} of {deck.words}
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Review your words</h1>
        <p className="mt-1 text-sm text-slate-700">{sourceLine}</p>
      </header>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-6" aria-labelledby="review-card">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Say it in the language you are learning</p>
        <p id="review-card" className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
          {card.word}
        </p>

        {revealed ? (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <p className="text-lg font-medium text-slate-900">{card.translation}</p>
            {card.definition && <p className="mt-1 text-sm text-slate-700">{card.definition}</p>}
            {card.example && (
              <p className="mt-2 text-sm italic text-slate-700">
                <span className="not-italic text-slate-500">Example: </span>
                {card.example}
              </p>
            )}
            {card.pronunciationUrl && (
              <a
                href={card.pronunciationUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-sm font-medium text-slate-700 underline"
              >
                Listen to it
              </a>
            )}
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-600">Try to recall it first, then check yourself.</p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {!revealed ? (
            <PrimaryButton type="button" onClick={() => setRevealed(true)}>
              Show the meaning
            </PrimaryButton>
          ) : (
            <PrimaryButton type="button" onClick={next}>
              {position === deck.cards.length ? "Start again" : "Next word"}
            </PrimaryButton>
          )}
          <Link
            to={`/lessons/${encodeURIComponent(card.lesson.id)}`}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            Open the lesson
          </Link>
        </div>
      </section>

      <nav className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="Review navigation">
        <Link to="/dashboard" className="font-medium text-slate-700 underline">
          Back to your progress
        </Link>
        <button
          type="button"
          onClick={next}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          Skip this word
        </button>
      </nav>
    </div>
  );
}
