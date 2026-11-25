import request from "supertest";
import type { Express } from "express";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { loadConfig } from "../../src/config.js";
import { MemoryRepository } from "../../src/repo/memory.js";
import { seedRepository } from "../../src/seed/seed.js";
import { MemorySessionStore } from "../../src/modules/auth/sessionStore.js";

interface Harness {
  app: Express;
  repo: MemoryRepository;
  sessions: MemorySessionStore;
  clock: { t: number };
}

async function harness(ttlMs?: number): Promise<Harness> {
  const repo = await seedRepository(new MemoryRepository());
  const clock = { t: 1_700_000_000_000 };
  const sessions = new MemorySessionStore({ ttlMs, now: () => clock.t });
  const app = createApp({ config: loadConfig({ NODE_ENV: "test" }), repo, sessions });
  return { app, repo, sessions, clock };
}

const NEW_USER = {
  firstName: "Mara",
  lastName: "Lindqvist",
  email: "mara@example.com",
  password: "Sunshine2026"
};

async function signIn(app: Express, email: string, password: string) {
  const agent = request.agent(app);
  const response = await agent.post("/api/auth/login").send({ email, password });
  return { agent, response };
}

describe("POST /api/auth/register", () => {
  it("creates a student, signs them in and never returns the password hash", async () => {
    const { app, sessions } = await harness();

    const response = await request(app).post("/api/auth/register").send(NEW_USER);

    expect(response.status).toBe(201);
    expect(response.headers["set-cookie"]?.[0]).toMatch(/sayso_sid=/);
    expect(response.headers["set-cookie"]?.[0]).toMatch(/HttpOnly/i);
    expect(response.body.data.user).toMatchObject({
      firstName: "Mara",
      lastName: "Lindqvist",
      email: "mara@example.com",
      role: "student"
    });
    expect(response.body.data.user.id).toBeTypeOf("string");
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|Sunshine2026/);
    expect(sessions.size()).toBe(1);
  });

  it("always registers a student even when the payload asks for admin", async () => {
    const { app } = await harness();

    const response = await request(app)
      .post("/api/auth/register")
      .send({ ...NEW_USER, role: "admin" });

    expect(response.status).toBe(201);
    expect(response.body.data.user.role).toBe("student");
  });

  it("answers 409 when the email already exists, whatever its case", async () => {
    const { app } = await harness();

    const response = await request(app)
      .post("/api/auth/register")
      .send({ ...NEW_USER, email: "STUDENT@example.com" });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({ code: "conflict" });
    expect(response.body.error.message).toMatch(/email/i);
  });

  it("rejects a weak password and names the field", async () => {
    const { app } = await harness();

    const response = await request(app)
      .post("/api/auth/register")
      .send({ ...NEW_USER, password: "short" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("validation_failed");
    const details = response.body.error.details as Array<{ field: string }>;
    expect(details.length).toBeGreaterThanOrEqual(1);
    expect(details.every((detail) => detail.field === "password")).toBe(true);
  });

  it("rejects an unknown native language as a bad reference", async () => {
    const { app } = await harness();

    const response = await request(app)
      .post("/api/auth/register")
      .send({ ...NEW_USER, nativeLanguageId: "lang_kl" });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      expect.objectContaining({ field: "nativeLanguageId" })
    ]);
  });
});

describe("POST /api/auth/login", () => {
  it("signs in a seeded learner and /me returns them", async () => {
    const { app } = await harness();

    const { agent, response } = await signIn(app, "student@example.com", "Password123!");

    expect(response.status).toBe(200);
    expect(response.body.data.user.email).toBe("student@example.com");
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.data.user).toMatchObject({ email: "student@example.com", role: "student" });
    expect(JSON.stringify(me.body)).not.toMatch(/passwordHash/);
  });

  it("answers the same 401 message for a wrong password and an unknown email", async () => {
    const { app } = await harness();

    const wrong = await request(app)
      .post("/api/auth/login")
      .send({ email: "student@example.com", password: "not-the-password" });
    const unknown = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@example.com", password: "not-the-password" });

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
    expect(wrong.body.error.message).toMatch(/email or password/i);
    expect(unknown.headers["set-cookie"]).toBeUndefined();
  });

  it("refuses a disabled account with the same generic message", async () => {
    const { app, repo } = await harness();
    const user = await repo.users.findByEmail("student@example.com");
    await repo.users.update(user!.id, { disabled: true });

    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "student@example.com", password: "Password123!" });

    expect(response.status).toBe(401);
    expect(response.body.error.message).toMatch(/email or password/i);
  });

  it("answers 429 after twenty attempts in the window, even with the right password", async () => {
    const { app } = await harness();

    for (let i = 0; i < 20; i += 1) {
      await request(app).post("/api/auth/login").send({ email: "student@example.com", password: "wrong" });
    }
    const blocked = await request(app)
      .post("/api/auth/login")
      .send({ email: "student@example.com", password: "Password123!" });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("rate_limited");
  }, 20_000);
});

describe("protected routes", () => {
  it("answers 401 without a session on /me, /profile and admin", async () => {
    const { app } = await harness();

    for (const path of ["/api/auth/me", "/api/users/profile", "/api/admin/overview"]) {
      const response = await request(app).get(path);
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("unauthenticated");
    }
  });

  it("answers 403 for a student and 200 for an admin on the admin overview", async () => {
    const { app } = await harness();

    const student = await signIn(app, "student@example.com", "Password123!");
    const admin = await signIn(app, "admin@example.com", "Password123!");

    const denied = await student.agent.get("/api/admin/overview");
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("forbidden");

    const allowed = await admin.agent.get("/api/admin/overview");
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.counts.users).toBe(2);
  });
});

describe("POST /api/auth/logout", () => {
  it("ends the session server-side and clears the cookie", async () => {
    const { app, sessions } = await harness();
    const { agent } = await signIn(app, "student@example.com", "Password123!");

    const out = await agent.post("/api/auth/logout");
    expect(out.status).toBe(200);
    expect(out.headers["set-cookie"]?.[0]).toMatch(/sayso_sid=;/);
    expect(sessions.size()).toBe(0);

    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });
});

describe("session lifetime", () => {
  it("expires the session once the clock passes the TTL", async () => {
    const { app, clock } = await harness(60_000);
    const { agent } = await signIn(app, "student@example.com", "Password123!");
    expect((await agent.get("/api/auth/me")).status).toBe(200);

    clock.t += 60_001;

    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });

  it("ignores a forged session cookie", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/auth/me").set("cookie", "sayso_sid=forged-session-id");

    expect(response.status).toBe(401);
  });
});

describe("profile", () => {
  it("updates the learner's own names", async () => {
    const { agent } = await signIn((await harness()).app, "student@example.com", "Password123!");

    const response = await agent
      .put("/api/users/profile")
      .send({ firstName: "Daniela", lastName: "Okafor-Smith" });

    expect(response.status).toBe(200);
    expect(response.body.data.user).toMatchObject({ firstName: "Daniela", lastName: "Okafor-Smith" });
  });

  it("stores a native language and rejects an unknown one", async () => {
    const { agent, response: signedIn } = await signIn((await harness()).app, "student@example.com", "Password123!");
    expect(signedIn.status).toBe(200);

    const ok = await agent.put("/api/users/profile").send({ nativeLanguageId: "lang_fr" });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.nativeLanguageId).toBe("lang_fr");

    const bad = await agent.put("/api/users/profile").send({ nativeLanguageId: "lang_xx" });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details).toEqual([expect.objectContaining({ field: "nativeLanguageId" })]);
  });

  it("rejects an empty update", async () => {
    const { agent } = await signIn((await harness()).app, "student@example.com", "Password123!");

    const response = await agent.put("/api/users/profile").send({});

    expect(response.status).toBe(400);
  });
});

describe("PUT /api/users/password", () => {
  it("refuses a wrong current password and leaves the old one working", async () => {
    const { app } = await harness();
    const { agent } = await signIn(app, "student@example.com", "Password123!");

    const response = await agent
      .put("/api/users/password")
      .send({ currentPassword: "WrongPassword1", newPassword: "NewSecret2026" });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([expect.objectContaining({ field: "currentPassword" })]);
    const stillWorks = await request(app)
      .post("/api/auth/login")
      .send({ email: "student@example.com", password: "Password123!" });
    expect(stillWorks.status).toBe(200);
  });

  it("changes the password, signs out other devices and keeps this one", async () => {
    const { app } = await harness();
    const first = await signIn(app, "student@example.com", "Password123!");
    const second = await signIn(app, "student@example.com", "Password123!");
    expect(second.response.status).toBe(200);

    const changed = await first.agent
      .put("/api/users/password")
      .send({ currentPassword: "Password123!", newPassword: "NewSecret2026" });
    expect(changed.status).toBe(200);

    expect((await first.agent.get("/api/auth/me")).status).toBe(200);
    expect((await second.agent.get("/api/auth/me")).status).toBe(401);

    const old = await request(app)
      .post("/api/auth/login")
      .send({ email: "student@example.com", password: "Password123!" });
    expect(old.status).toBe(401);
    const fresh = await request(app)
      .post("/api/auth/login")
      .send({ email: "student@example.com", password: "NewSecret2026" });
    expect(fresh.status).toBe(200);
  });

  it("refuses to reuse the current password", async () => {
    const { app } = await harness();
    const { agent } = await signIn(app, "student@example.com", "Password123!");

    const response = await agent
      .put("/api/users/password")
      .send({ currentPassword: "Password123!", newPassword: "Password123!" });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([expect.objectContaining({ field: "newPassword" })]);
  });
});
