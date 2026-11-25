import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, messageOf } from "../../lib/api.js";
import {
  createCourse,
  fetchCourses,
  fetchOverview,
  fetchUsers,
  updateCourse,
  updateUser,
  type AdminCourseRow,
  type AdminOverview,
  type AdminUserRow
} from "../../lib/admin.js";
import type { Level } from "../../lib/catalog.js";
import { Badge, EmptyState, FieldError, FormProblem, LoadingBlock, PrimaryButton, ProblemBlock, SelectField, TextField } from "../../components/ui.js";

const LEVELS: Level[] = ["A1", "A2", "B1", "B2"];

type Load =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; overview: AdminOverview; users: AdminUserRow[]; courses: AdminCourseRow[] };

export default function AdminHome() {
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState({ title: "", languageId: "", level: "A1" as Level, description: "" });

  useEffect(() => {
    let alive = true;
    setState({ kind: "loading" });
    Promise.all([fetchOverview(), fetchUsers(), fetchCourses(), fetchLanguages()])
      .then(([overview, users, courses, languages]) => {
        if (!alive) return;
        setState({ kind: "ready", overview, users, courses });
        setDraft((current) => (current.languageId ? current : { ...current, languageId: languages[0]?.id ?? "" }));
      })
      .catch((error: unknown) => {
        if (alive) setState({ kind: "error", message: messageOf(error) });
      });
    return () => {
      alive = false;
    };
  }, [reload]);

  const [languages, setLanguages] = useState<Array<{ id: string; name: string }>>([]);
  async function fetchLanguages() {
    const response = await fetch("/api/languages", { headers: { Accept: "application/json" } });
    const body = (await response.json()) as { data?: { languages?: Array<{ id: string; name: string }> } };
    const rows = body.data?.languages ?? [];
    setLanguages(rows);
    return rows;
  }

  async function run(key: string, action: () => Promise<unknown>) {
    setBusy(key);
    setProblem(null);
    try {
      await action();
      setReload((value) => value + 1);
    } catch (error) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fieldErrors());
        setProblem(error.message);
      } else {
        setProblem(messageOf(error));
      }
    } finally {
      setBusy(null);
    }
  }

  if (state.kind === "loading") return <LoadingBlock label="Loading the content tools…" />;
  if (state.kind === "error") return <ProblemBlock title="We could not load the admin tools" message={state.message} onRetry={() => setReload((value) => value + 1)} />;

  const { overview, users, courses } = state;

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-semibold">Content and people</h1>
        <p className="mt-1 text-sm text-slate-600">
          {overview.publishedCourses} of {overview.counts.courses} courses published · {overview.counts.lessons} lessons ·{" "}
          {overview.counts.questions} questions · {overview.studentCount} learners · {overview.adminCount} admins
        </p>
      </div>

      <section aria-labelledby="courses-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="courses-heading" className="text-lg font-semibold">Courses</h2>
        </div>
        {courses.length === 0 ? (
          <EmptyState title="No courses yet">Create the first course below; lessons need a course to live in.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {courses.map((course) => (
              <li key={course.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <Link to={`/admin/courses/${course.id}`} className="font-medium underline-offset-2 hover:underline">
                    {course.title}
                  </Link>
                  <p className="text-xs text-slate-600">
                    {course.language?.name ?? "Unknown language"} · {course.level} · {course.moduleCount} modules ·{" "}
                    {course.publishedLessons}/{course.lessonCount} lessons published
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={course.isPublished ? "emerald" : "slate"}>{course.isPublished ? "Published" : "Draft"}</Badge>
                  <PrimaryButton
                    type="button"
                    busy={busy === `course-${course.id}`}
                    onClick={() =>
                      run(`course-${course.id}`, () => updateCourse(course.id, { isPublished: !course.isPublished }))
                    }
                  >
                    {course.isPublished ? "Unpublish" : "Publish"}
                  </PrimaryButton>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form
          className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
          onSubmit={(event) => {
            event.preventDefault();
            setFieldErrors({});
            void run("new-course", () => createCourse(draft)).then(() =>
              setDraft({ title: "", languageId: languages[0]?.id ?? "", level: "A1", description: "" })
            );
          }}
        >
          <h3 className="text-sm font-semibold">New course</h3>
          {problem && <FormProblem message={problem} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Title"
              name="title"
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              error={fieldErrors.title}
              required
            />
            <SelectField label="Language" value={draft.languageId} onChange={(event) => setDraft({ ...draft, languageId: event.target.value })}>
              {languages.map((language) => (
                <option key={language.id} value={language.id}>
                  {language.name}
                </option>
              ))}
            </SelectField>
            <SelectField label="Level" value={draft.level} onChange={(event) => setDraft({ ...draft, level: event.target.value as Level })}>
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Description"
              name="description"
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              error={fieldErrors.description}
            />
          </div>
          <FieldError message={fieldErrors.languageId ?? fieldErrors.level ?? ""} />
          <PrimaryButton busy={busy === "new-course"} disabled={!draft.title.trim() || !draft.languageId}>
            Create course
          </PrimaryButton>
        </form>
      </section>

      <section aria-labelledby="users-heading" className="space-y-3">
        <h2 id="users-heading" className="text-lg font-semibold">People</h2>
        {problem && <FormProblem message={problem} />}
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-2">Name</th>
                <th className="px-4 py-2">Email</th>
                <th className="px-4 py-2">Role</th>
                <th className="px-4 py-2">Lessons done</th>
                <th className="px-4 py-2">Attempts</th>
                <th className="px-4 py-2">Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((user) => (
                <tr key={user.id} className={user.disabled ? "text-slate-400" : undefined}>
                  <td className="px-4 py-2">
                    {user.firstName} {user.lastName}
                  </td>
                  <td className="px-4 py-2">{user.email}</td>
                  <td className="px-4 py-2">
                    <select
                      aria-label={`Role for ${user.email}`}
                      value={user.role}
                      disabled={busy === `user-${user.id}`}
                      onChange={(event) => void run(`user-${user.id}`, () => updateUser(user.id, { role: event.target.value as "student" | "admin" }))}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
                    >
                      <option value="student">Student</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className="px-4 py-2">{user.completedLessons}</td>
                  <td className="px-4 py-2">{user.attempts}</td>
                  <td className="px-4 py-2">
                    <button
                      type="button"
                      disabled={busy === `user-${user.id}`}
                      onClick={() => void run(`user-${user.id}`, () => updateUser(user.id, { disabled: !user.disabled }))}
                      className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-100 disabled:text-slate-600"
                    >
                      {user.disabled ? "Enable" : "Disable"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
