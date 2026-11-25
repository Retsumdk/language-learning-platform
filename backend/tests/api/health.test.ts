import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createApp } from "../../src/app.js";
import { loadConfig } from "../../src/config.js";
import { MemoryRepository } from "../../src/repo/memory.js";
import { seedRepository } from "../../src/seed/seed.js";
import { body } from "../../src/middleware/validate.js";
import { rateLimit } from "../../src/middleware/rateLimit.js";
import { errorHandler } from "../../src/middleware/errors.js";
import { AppError } from "../../src/utils/errors.js";

async function app() {
  const repo = await seedRepository(new MemoryRepository());
  return createApp({ config: loadConfig({ NODE_ENV: "test" }), repo });
}

describe("GET /api/health", () => {
  it("answers 200 with the storage kind and seeded counts", async () => {
    const response = await request(await app()).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ status: "ok", storage: "memory" });
    expect(response.body.data.counts.languages).toBe(4);
    expect(typeof response.body.data.time).toBe("string");
  });

  it("advertises the service at the root without leaking internals", async () => {
    const response = await request(await app()).get("/");

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBeTypeOf("string");
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|databaseUrl|SESSION_SECRET/);
  });
});

describe("error surface", () => {
  it("answers 404 with the documented shape for an unknown route", async () => {
    const response = await request(await app()).get("/api/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({ code: "not_found" });
    expect(response.body.error.message).toContain("/api/does-not-exist");
  });

  it("answers 404, not 405, for a method that has no route", async () => {
    expect((await request(await app()).post("/api/health")).status).toBe(404);
  });

  it("rejects malformed JSON with 400 instead of a stack trace", async () => {
    const response = await request(await app())
      .post("/api/health")
      .set("content-type", "application/json")
      .send('{"broken":');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("validation_failed");
    expect(response.body.error.message).toMatch(/not valid JSON/i);
    expect(JSON.stringify(response.body)).not.toMatch(/at Object\.|node_modules/);
  });

  it("sends security headers on every response", async () => {
    const response = await request(await app()).get("/api/health");

    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("DENY");
    expect(response.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("validation middleware", () => {
  function miniApp() {
    const app = express();
    app.use(express.json());
    app.post(
      "/echo",
      body(z.object({ email: z.string().email(), age: z.coerce.number().int().min(18) })),
      (req, res) => res.json({ data: req.body })
    );
    app.use(errorHandler);
    return app;
  }

  it("passes parsed values downstream, including coercions", async () => {
    const response = await request(miniApp()).post("/echo").send({ email: "dana@example.com", age: "34" });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ email: "dana@example.com", age: 34 });
  });

  it("names the offending field when the body is invalid", async () => {
    const response = await request(miniApp()).post("/echo").send({ email: "nope", age: 12 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("validation_failed");
    expect(response.body.error.details).toEqual([
      expect.objectContaining({ field: "email" }),
      expect.objectContaining({ field: "age" })
    ]);
  });
});

describe("rate limiting", () => {
  function limited(max: number, clock: { t: number }) {
    const app = express();
    app.post("/login", rateLimit({ max, windowMs: 60_000, now: () => clock.t }), (_req, res) => res.json({ data: "ok" }));
    app.use(errorHandler);
    return app;
  }

  it("allows the budget then answers 429 with a retry hint", async () => {
    const clock = { t: 1_000_000 };
    const server = limited(2, clock);

    expect((await request(server).post("/login")).status).toBe(200);
    expect((await request(server).post("/login")).status).toBe(200);
    const blocked = await request(server).post("/login");

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("rate_limited");
    expect(blocked.body.error.message).toMatch(/try again in \d+ seconds/i);
  });

  it("lets the caller back in once the window has passed", async () => {
    const clock = { t: 2_000_000 };
    const server = limited(1, clock);
    await request(server).post("/login");
    expect((await request(server).post("/login")).status).toBe(429);

    clock.t += 61_000;

    expect((await request(server).post("/login")).status).toBe(200);
  });
});

describe("AppError", () => {
  it("builds the documented status/code pairs", () => {
    expect(AppError.badRequest("x").status).toBe(400);
    expect(AppError.unauthorized().status).toBe(401);
    expect(AppError.forbidden().status).toBe(403);
    expect(AppError.notFound().status).toBe(404);
    expect(AppError.conflict("dup").status).toBe(409);
    expect(AppError.tooMany().status).toBe(429);
  });
});
