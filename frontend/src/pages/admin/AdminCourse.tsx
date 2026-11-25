import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, messageOf } from "../../lib/api.js";
import { createLesson, createModule, fetchCourse, updateCourse, updateLesson, updateModule, type AdminCourseDetail } from "../../lib/admin.js";
import { Badge, EmptyState, FieldError, FormProblem, LoadingBlock, PrimaryButton, ProblemBlock, TextField } from "../../components/ui.js";

type Load = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; course: AdminCourseDetail };

export default function AdminCourse() {
  const { courseId = "" } = useParams();
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [moduleTitle, setModuleTitle] = useState("");
  const [lessonDraft, setLessonDraft] = useState<Record<string, { title: string; open: boolean }>>({});

  useEffect(() => {
    let alive = true;
    setState({ kind: "loading" });
    fetchCourse(courseId)
      .then((course) => {
        if (alive) setState({ kind: "ready", course });
      })
      .catch((error: unknown) => {
        if (alive) setState({ kind: "error", message: messageOf(error) });
      });
    return () => {
      alive = false;
    };
  }, [courseId, reload]);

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

  if (state.kind === "loading") return <LoadingBlock label="Opening the course…" />;
  if (state.kind === "error")
    return (
      <div className="space-y-4">
        <ProblemBlock
          title="We could not open that course"
          message={state.message}
          onRetry={() => setReload((value) => value + 1)}
        />
        <Link to="/admin" className="text-sm underline">
          ← All courses
        </Link>
      </div>
    );

  const { course } = state;

  return (
    <div className="space-y-8">
      <div>
        <Link to="/admin" className="text-sm underline">
          ← All courses
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{course.title}</h1>
            <p className="text-sm text-slate-600">
              {course.language?.name ?? "Unknown language"} · {course.level} · {course.modules.length} modules
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={course.isPublished ? "emerald" : "slate"}>{course.isPublished ? "Published" : "Draft"}</Badge>
            <PrimaryButton
              type="button"
              busy={busy === "publish"}
              onClick={() => void run("publish", () => updateCourse(course.id, { isPublished: !course.isPublished }))}
            >
              {course.isPublished ? "Unpublish course" : "Publish course"}
            </PrimaryButton>
          </div>
        </div>
      </div>

      {problem && <FormProblem message={problem} />}

      {course.modules.length === 0 ? (
        <EmptyState title="This course has no modules yet">Add the first module below, then file lessons under it.</EmptyState>
      ) : (
        <div className="space-y-6">
          {course.modules.map((module) => (
            <section key={module.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">
                  <span className="text-slate-500">{module.orderNumber}. </span>
                  {module.title}
                </h2>
                <form
                  className="flex items-center gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const input = (event.currentTarget.elements.namedItem(`module-title-${module.id}`) as HTMLInputElement).value.trim();
                    if (!input) return;
                    void run(`module-${module.id}`, () => updateModule(module.id, { title: input }));
                  }}
                >
                  <input
                    aria-label={`Rename ${module.title}`}
                    id={`module-title-${module.id}`}
                    defaultValue={module.title}
                    className="rounded-md border border-slate-300 px-2 py-1 text-sm"
                  />
                  <button type="submit" className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-100">
                    Rename
                  </button>
                </form>
              </div>

              {module.lessons.length === 0 ? (
                <p className="mt-2 text-sm text-slate-600">No lessons in this module yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {module.lessons.map((lesson) => (
                    <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-slate-500">{lesson.orderNumber}.</span>
                        <Link to={`/admin/lessons/${lesson.id}`} className="text-sm font-medium underline-offset-2 hover:underline">
                          {lesson.title}
                        </Link>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={lesson.isPublished ? "emerald" : "slate"}>{lesson.isPublished ? "Published" : "Draft"}</Badge>
                        <button
                          type="button"
                          disabled={busy === `lesson-${lesson.id}`}
                          onClick={() => void run(`lesson-${lesson.id}`, () => updateLesson(lesson.id, { isPublished: !lesson.isPublished }))}
                          className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-100 disabled:text-slate-600"
                        >
                          {lesson.isPublished ? "Unpublish" : "Publish"}
                        </button>
                        <Link to={`/lessons/${lesson.id}`} className="text-xs underline">
                          Preview
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {lessonDraft[module.id]?.open ? (
                <form
                  className="mt-3 flex flex-wrap items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const title = lessonDraft[module.id]?.title ?? "";
                    void run(`new-lesson-${module.id}`, () => createLesson({ moduleId: module.id, title })).then((ok) => {
                      if (ok) setLessonDraft({ ...lessonDraft, [module.id]: { title: "", open: false } });
                    });
                  }}
                >
                  <TextField
                    label="New lesson title"
                    name={`new-lesson-${module.id}`}
                    value={lessonDraft[module.id]?.title ?? ""}
                    onChange={(event) => setLessonDraft({ ...lessonDraft, [module.id]: { title: event.target.value, open: true } })}
                    error={fieldErrors.title}
                  />
                  <PrimaryButton busy={busy === `new-lesson-${module.id}`} disabled={!(lessonDraft[module.id]?.title ?? "").trim()}>
                    Add lesson
                  </PrimaryButton>
                  <button
                    type="button"
                    onClick={() => setLessonDraft({ ...lessonDraft, [module.id]: { title: "", open: false } })}
                    className="text-sm underline"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setLessonDraft({ ...lessonDraft, [module.id]: { title: "", open: true } })}
                  className="mt-3 text-sm font-medium underline"
                >
                  Add a lesson to this module
                </button>
              )}
            </section>
          ))}
        </div>
      )}

      <form
        className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void run("new-module", () => createModule(course.id, { title: moduleTitle })).then((ok) => {
            if (ok) setModuleTitle("");
          });
        }}
      >
        <h2 className="text-sm font-semibold">New module</h2>
        <TextField
          label="Module title"
          name="module-title"
          value={moduleTitle}
          onChange={(event) => setModuleTitle(event.target.value)}
          error={fieldErrors.title}
          required
        />
        <FieldError message={fieldErrors.moduleId ?? ""} />
        <PrimaryButton busy={busy === "new-module"} disabled={!moduleTitle.trim()}>
          Add module
        </PrimaryButton>
      </form>
    </div>
  );
}
