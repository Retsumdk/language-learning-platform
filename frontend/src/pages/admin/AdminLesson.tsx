import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, messageOf } from "../../lib/api.js";
import {
  addGrammar,
  addQuestion,
  addVocabulary,
  createQuiz,
  fetchLesson,
  removeGrammar,
  removeQuestion,
  removeVocabulary,
  updateLesson,
  updateQuiz,
  type AdminLessonDetail,
  type AdminQuestionRow
} from "../../lib/admin.js";
import { Badge, FormProblem, LoadingBlock, PrimaryButton, ProblemBlock, SelectField, TextField } from "../../components/ui.js";

type Load = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; lesson: AdminLessonDetail };
type DraftAnswer = { answerText: string; isCorrect: boolean; matchKey: string };

const blankAnswers = (): DraftAnswer[] => [
  { answerText: "", isCorrect: true, matchKey: "" },
  { answerText: "", isCorrect: false, matchKey: "" }
];

const QUESTION_TYPES: Array<{ value: AdminQuestionRow["questionType"]; label: string }> = [
  { value: "multiple_choice", label: "Choose one" },
  { value: "true_false", label: "True or false" },
  { value: "fill_blank", label: "Fill in the blank" },
  { value: "matching", label: "Match a pair" }
];

export default function AdminLesson() {
  const { lessonId = "" } = useParams();
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [word, setWord] = useState({ word: "", translation: "", example: "" });
  const [topic, setTopic] = useState({ title: "", explanation: "" });
  const [quizDraft, setQuizDraft] = useState({ title: "", passingScore: 70 });
  const [question, setQuestion] = useState({
    questionText: "",
    questionType: "multiple_choice" as AdminQuestionRow["questionType"],
    points: 1,
    answers: blankAnswers()
  });

  useEffect(() => {
    let alive = true;
    setState({ kind: "loading" });
    fetchLesson(lessonId)
      .then((lesson) => {
        if (!alive) return;
        setState({ kind: "ready", lesson });
        if (lesson.quiz) setQuizDraft({ title: lesson.quiz.title, passingScore: lesson.quiz.passingScore });
      })
      .catch((error: unknown) => {
        if (alive) setState({ kind: "error", message: messageOf(error) });
      });
    return () => {
      alive = false;
    };
  }, [lessonId, reload]);

  async function run(key: string, action: () => Promise<unknown>) {
    setBusy(key);
    setProblem(null);
    setFieldErrors({});
    try {
      await action();
      setReload((value) => value + 1);
      return true;
    } catch (error) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fieldErrors());
        setProblem(error.message);
      } else {
        setProblem(messageOf(error));
      }
      return false;
    } finally {
      setBusy(null);
    }
  }

  if (state.kind === "loading") return <LoadingBlock label="Opening the lesson…" />;
  if (state.kind === "error")
    return (
      <div className="space-y-4">
        <ProblemBlock
          title="We could not open that lesson"
          message={state.message}
          onRetry={() => setReload((value) => value + 1)}
        />
        <Link to="/admin" className="text-sm underline">
          ← All courses
        </Link>
      </div>
    );

  const { lesson } = state;

  return (
    <div className="space-y-8">
      <div>
        <Link to={`/admin/courses/${lesson.courseId}`} className="text-sm underline">
          ← {lesson.course?.title ?? "Back to the course"}
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">{lesson.title}</h1>
          <div className="flex items-center gap-2">
            <Badge tone={lesson.isPublished ? "emerald" : "slate"}>{lesson.isPublished ? "Published" : "Draft"}</Badge>
            <PrimaryButton
              type="button"
              busy={busy === "publish"}
              onClick={() => void run("publish", () => updateLesson(lesson.id, { isPublished: !lesson.isPublished }))}
            >
              {lesson.isPublished ? "Unpublish lesson" : "Publish lesson"}
            </PrimaryButton>
          </div>
        </div>
      </div>

      {problem && <FormProblem message={problem} />}

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold">Reading text</h2>
        <form
          className="mt-2 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            const content = (event.currentTarget.elements.namedItem("content") as HTMLTextAreaElement).value;
            void run("content", () => updateLesson(lesson.id, { content }));
          }}
        >
          <label htmlFor="content" className="sr-only">
            Reading text
          </label>
          <textarea
            id="content"
            name="content"
            aria-describedby="content-hint"
            defaultValue={lesson.content}
            rows={5}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <p id="content-hint" className="text-xs text-slate-600">
            Plain text. Blank lines separate paragraphs; learners read this above the vocabulary.
          </p>
          <PrimaryButton busy={busy === "content"}>Save reading</PrimaryButton>
        </form>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold">Vocabulary ({lesson.vocabulary.length})</h2>
        {lesson.vocabulary.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">No words yet. A lesson reads better with five to seven.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {lesson.vocabulary.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="font-medium">{row.word}</span> — {row.translation}
                  {row.example && <span className="ml-2 text-slate-500">{row.example}</span>}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${row.word}`}
                  disabled={busy === `word-${row.id}`}
                  onClick={() => void run(`word-${row.id}`, () => removeVocabulary(row.id))}
                  className="text-xs underline disabled:text-slate-600"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="mt-3 grid gap-2 sm:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run("add-word", () => addVocabulary(lesson.id, word)).then((ok) => {
              if (ok) setWord({ word: "", translation: "", example: "" });
            });
          }}
        >
          <TextField label="Word" name="word" value={word.word} onChange={(event) => setWord({ ...word, word: event.target.value })} error={fieldErrors.word} />
          <TextField
            label="Translation"
            name="translation"
            value={word.translation}
            onChange={(event) => setWord({ ...word, translation: event.target.value })}
            error={fieldErrors.translation}
          />
          <TextField label="Example" name="example" value={word.example} onChange={(event) => setWord({ ...word, example: event.target.value })} />
          <div className="flex items-end">
            <PrimaryButton busy={busy === "add-word"} disabled={!word.word.trim() || !word.translation.trim()}>
              Add word
            </PrimaryButton>
          </div>
        </form>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold">Grammar ({lesson.grammar.length})</h2>
        {lesson.grammar.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">No grammar topic on this lesson.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {lesson.grammar.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="font-medium">{row.title}</span> — {row.explanation}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${row.title}`}
                  disabled={busy === `grammar-${row.id}`}
                  onClick={() => void run(`grammar-${row.id}`, () => removeGrammar(row.id))}
                  className="text-xs underline disabled:text-slate-600"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="mt-3 grid gap-2 sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            void run("add-grammar", () => addGrammar(lesson.id, topic)).then((ok) => {
              if (ok) setTopic({ title: "", explanation: "" });
            });
          }}
        >
          <TextField label="Title" name="grammar-title" value={topic.title} onChange={(event) => setTopic({ ...topic, title: event.target.value })} error={fieldErrors.title} />
          <TextField
            label="Explanation"
            name="grammar-explanation"
            value={topic.explanation}
            onChange={(event) => setTopic({ ...topic, explanation: event.target.value })}
            error={fieldErrors.explanation}
          />
          <div className="flex items-end">
            <PrimaryButton busy={busy === "add-grammar"} disabled={!topic.title.trim() || topic.explanation.trim().length < 3}>
              Add topic
            </PrimaryButton>
          </div>
        </form>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold">Quiz</h2>
        {!lesson.quiz ? (
          <form
            className="mt-2 flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void run("new-quiz", () => createQuiz(lesson.id, quizDraft));
            }}
          >
            <TextField label="Title" name="quiz-title" value={quizDraft.title} onChange={(event) => setQuizDraft({ ...quizDraft, title: event.target.value })} error={fieldErrors.title} />
            <TextField
              label="Pass mark"
              name="passing-score"
              type="number"
              value={String(quizDraft.passingScore)}
              onChange={(event) => setQuizDraft({ ...quizDraft, passingScore: Number(event.target.value) })}
              error={fieldErrors.passingScore}
            />
            <PrimaryButton busy={busy === "new-quiz"} disabled={quizDraft.title.trim().length < 3}>
              Create quiz
            </PrimaryButton>
          </form>
        ) : (
          <div className="mt-2 space-y-4">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void run("quiz", () => updateQuiz(lesson.quiz!.id, quizDraft));
              }}
            >
              <TextField label="Title" name="quiz-title" value={quizDraft.title} onChange={(event) => setQuizDraft({ ...quizDraft, title: event.target.value })} error={fieldErrors.title} />
              <TextField
                label="Pass mark"
                name="quiz-pass"
                type="number"
                value={String(quizDraft.passingScore)}
                onChange={(event) => setQuizDraft({ ...quizDraft, passingScore: Number(event.target.value) })}
                error={fieldErrors.passingScore}
              />
              <PrimaryButton busy={busy === "quiz"}>Save quiz</PrimaryButton>
            </form>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Questions ({lesson.quiz.questions.length})
              </h3>
              {lesson.quiz.questions.length === 0 ? (
                <p className="mt-1 text-sm text-slate-600">No questions yet — a quiz without questions scores nothing.</p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100">
                  {lesson.quiz.questions.map((row) => (
                    <li key={row.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                      <div>
                        <p>
                          <span className="text-slate-500">{row.orderNumber}. </span>
                          {row.questionText}{" "}
                          <span className="text-xs text-slate-500">
                            ({QUESTION_TYPES.find((type) => type.value === row.questionType)?.label ?? row.questionType}, {row.points} pt)
                          </span>
                        </p>
                        <p className="text-xs text-slate-600">
                          {row.answers.map((answer) => `${answer.answerText}${answer.isCorrect ? " ✓" : ""}${answer.matchKey ? ` → ${answer.matchKey}` : ""}`).join(" · ")}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove question ${row.orderNumber}`}
                        disabled={busy === `question-${row.id}`}
                        onClick={() => void run(`question-${row.id}`, () => removeQuestion(row.id))}
                        className="text-xs underline disabled:text-slate-600"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <form
              className="space-y-2 rounded-md bg-slate-50 p-3"
              onSubmit={(event) => {
                event.preventDefault();
                void run("add-question", () =>
                  addQuestion(lesson.quiz!.id, {
                    questionText: question.questionText,
                    questionType: question.questionType,
                    points: question.points,
                    answers: question.answers
                      .filter((answer) => answer.answerText.trim())
                      .map((answer) => ({
                        answerText: answer.answerText,
                        isCorrect: answer.isCorrect,
                        matchKey: question.questionType === "matching" ? answer.matchKey : null
                      }))
                  })
                ).then((ok) => {
                  if (ok) setQuestion({ ...question, questionText: "", answers: blankAnswers() });
                });
              }}
            >
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Add a question</h3>
              <TextField
                label="Question"
                name="question-text"
                value={question.questionText}
                onChange={(event) => setQuestion({ ...question, questionText: event.target.value })}
                error={fieldErrors.questionText}
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <SelectField
                  label="Type"
                  value={question.questionType}
                  onChange={(event) => setQuestion({ ...question, questionType: event.target.value as AdminQuestionRow["questionType"] })}
                >
                  {QUESTION_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </SelectField>
                <TextField
                  label="Points"
                  name="points"
                  type="number"
                  value={String(question.points)}
                  onChange={(event) => setQuestion({ ...question, points: Number(event.target.value) })}
                />
              </div>
              <div className="space-y-2">
                {question.answers.map((answer, index) => (
                  <div key={index} className="grid items-end gap-2 sm:grid-cols-4">
                    <TextField
                      label={`Option ${index + 1}`}
                      name={`answer-${index}`}
                      value={answer.answerText}
                      onChange={(event) => {
                        const answers = [...question.answers];
                        answers[index] = { ...answer, answerText: event.target.value };
                        setQuestion({ ...question, answers });
                      }}
                    />
                    {question.questionType === "matching" && (
                      <TextField
                        label="Matches"
                        name={`match-${index}`}
                        value={answer.matchKey}
                        onChange={(event) => {
                          const answers = [...question.answers];
                          answers[index] = { ...answer, matchKey: event.target.value };
                          setQuestion({ ...question, answers });
                        }}
                      />
                    )}
                    <label className="flex items-center gap-2 pb-2 text-sm">
                      <input
                        type="checkbox"
                        checked={answer.isCorrect}
                        onChange={(event) => {
                          const answers = [...question.answers];
                          answers[index] = { ...answer, isCorrect: event.target.checked };
                          setQuestion({ ...question, answers });
                        }}
                      />
                      Correct
                    </label>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setQuestion({ ...question, answers: [...question.answers, { answerText: "", isCorrect: false, matchKey: "" }] })}
                  className="text-sm underline"
                  disabled={question.answers.length >= 6}
                >
                  Add an option
                </button>
                <PrimaryButton busy={busy === "add-question"} disabled={question.questionText.trim().length < 3}>
                  Add question
                </PrimaryButton>
              </div>
            </form>
          </div>
        )}
      </section>
    </div>
  );
}
