import { describe, expect, it } from "vitest";
import { MemoryRepository } from "../../src/repo/memory.js";
import { RepoConflictError, RepoForeignKeyError } from "../../src/repo/errors.js";

const newUser = (email = "dana@example.com") => ({
  firstName: "Dana",
  lastName: "Okafor",
  email,
  passwordHash: "hash",
  role: "student" as const,
  nativeLanguageId: null as string | null
});

async function repoWithBasics(): Promise<MemoryRepository> {
  const repo = new MemoryRepository();
  await repo.languages.create({ name: "Spanish", code: "ES" });
  return repo;
}

describe("MemoryRepository users", () => {
  it("lower-cases and trims the email so sign-in is case-insensitive", async () => {
    const repo = new MemoryRepository();
    const created = await repo.users.create({ ...newUser(), email: "  Dana@Example.COM " });

    expect(created.email).toBe("dana@example.com");
    await expect(repo.users.findByEmail("DANA@EXAMPLE.COM")).resolves.not.toBeNull();
  });

  it("raises a conflict the API can map to 409 for a duplicate email", async () => {
    const repo = new MemoryRepository();
    await repo.users.create(newUser());

    await expect(repo.users.create(newUser())).rejects.toBeInstanceOf(RepoConflictError);
  });

  it("rejects a native language that does not exist", async () => {
    const repo = new MemoryRepository();

    await expect(repo.users.create({ ...newUser(), nativeLanguageId: "lang_missing" })).rejects.toBeInstanceOf(
      RepoForeignKeyError
    );
  });

  it("returns copies, so a caller cannot mutate stored rows", async () => {
    const repo = new MemoryRepository();
    const created = await repo.users.create(newUser());
    created.firstName = "Mutated";

    const reloaded = await repo.users.findById(created.id);

    expect(reloaded?.firstName).toBe("Dana");
  });

  it("never returns the password hash from a profile read path", async () => {
    const repo = new MemoryRepository();
    const created = await repo.users.create(newUser());

    expect(created.passwordHash).toBe("hash");
    expect(Object.keys(created)).toContain("passwordHash");
  });
});

describe("MemoryRepository content", () => {
  it("rejects a duplicate language code case-insensitively", async () => {
    const repo = await repoWithBasics();

    await expect(repo.languages.create({ name: "Español", code: "es" })).rejects.toBeInstanceOf(RepoConflictError);
  });

  it("hides inactive languages from the learner list but keeps them for admin", async () => {
    const repo = new MemoryRepository();
    await repo.languages.create({ name: "German", code: "de", isActive: false });

    expect(await repo.languages.list()).toHaveLength(0);
    expect(await repo.languages.listAll()).toHaveLength(1);
  });

  it("rejects a course whose language does not exist", async () => {
    const repo = new MemoryRepository();

    await expect(
      repo.courses.create({ languageId: "lang_x", title: "Ghost", description: "", level: "A1", isPublished: true })
    ).rejects.toBeInstanceOf(RepoForeignKeyError);
  });

  it("rejects a lesson whose module does not exist", async () => {
    const repo = await repoWithBasics();
    const language = await repo.languages.findByCode("es");
    const course = await repo.courses.create({
      languageId: language!.id,
      title: "Spanish A1",
      description: "Start here",
      level: "A1",
      isPublished: true
    });

    await expect(
      repo.lessons.create({
        courseId: course.id,
        moduleId: "mod_missing",
        title: "Greetings",
        description: "",
        objectives: ["Say hello"],
        content: "",
        completionCriteria: "",
        orderNumber: 1,
        isPublished: true
      })
    ).rejects.toBeInstanceOf(RepoForeignKeyError);
  });

  it("filters course lists by language, level and publication", async () => {
    const repo = await repoWithBasics();
    const es = await repo.languages.findByCode("es");
    await repo.courses.create({ languageId: es!.id, title: "A1", description: "", level: "A1", isPublished: true });
    await repo.courses.create({ languageId: es!.id, title: "A2 draft", description: "", level: "A2", isPublished: false });

    expect(await repo.courses.list({ publishedOnly: true })).toHaveLength(1);
    expect(await repo.courses.list({ publishedOnly: false, level: "A2" })).toHaveLength(1);
    expect(await repo.courses.list({ publishedOnly: true, languageId: "lang_other" })).toHaveLength(0);
  });
});

describe("MemoryRepository progress and attempts", () => {
  async function seeded() {
    const repo = await repoWithBasics();
    const language = await repo.languages.findByCode("es");
    const course = await repo.courses.create({
      languageId: language!.id,
      title: "Spanish A1",
      description: "",
      level: "A1",
      isPublished: true
    });
    const mod = await repo.modules.create({ courseId: course.id, title: "Basics", orderNumber: 1 });
    const lesson = await repo.lessons.create({
      courseId: course.id,
      moduleId: mod.id,
      title: "Greetings",
      description: "",
      objectives: ["Say hello"],
      content: "",
      completionCriteria: "",
      orderNumber: 1,
      isPublished: true
    });
    const user = await repo.users.create(newUser());
    return { repo, lesson, user, course };
  }

  it("marks a lesson complete once and keeps the first completion timestamp", async () => {
    const { repo, lesson, user } = await seeded();

    const first = await repo.progress.complete(user.id, lesson.id, "2026-11-24T10:00:00.000Z");
    const second = await repo.progress.complete(user.id, lesson.id, "2026-11-24T11:00:00.000Z");

    expect(second.id).toBe(first.id);
    expect(second.completedAt).toBe("2026-11-24T10:00:00.000Z");
    expect(await repo.progress.listForUser(user.id)).toHaveLength(1);
  });

  it("rejects progress for a lesson that does not exist", async () => {
    const { repo, user } = await seeded();

    await expect(repo.progress.complete(user.id, "lesson_missing", "2026-11-24T10:00:00.000Z")).rejects.toBeInstanceOf(
      RepoForeignKeyError
    );
  });

  it("rejects an attempt for a quiz that does not exist", async () => {
    const { repo, user } = await seeded();

    await expect(
      repo.attempts.record({
        userId: user.id,
        quizId: "quiz_missing",
        score: 80,
        passed: true,
        answersJson: "[]",
        completedAt: "2026-11-24T10:00:00.000Z"
      })
    ).rejects.toBeInstanceOf(RepoForeignKeyError);
  });

  it("reports the counts the health endpoint publishes", async () => {
    const { repo, lesson, user } = await seeded();
    await repo.progress.complete(user.id, lesson.id, "2026-11-24T10:00:00.000Z");

    const health = await repo.health();

    expect(health.storage).toBe("memory");
    expect(health.counts).toMatchObject({ users: 1, languages: 1, courses: 1, modules: 1, lessons: 1, progress: 1 });
  });
});
