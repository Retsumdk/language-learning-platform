import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { loadConfig } from "../../src/config.js";
import { MemoryRepository } from "../../src/repo/memory.js";
import { seedRepository } from "../../src/seed/seed.js";

const builtUi = mkdtempSync(path.join(tmpdir(), "sayso-ui-"));
writeFileSync(path.join(builtUi, "index.html"), "<!doctype html><html><body><div id=\"root\"></div></body></html>");
mkdirSync(path.join(builtUi, "assets"));
writeFileSync(path.join(builtUi, "assets", "app.js"), "console.log('sayso');");

afterAll(() => {
  rmSync(builtUi, { recursive: true, force: true });
});

async function appWithUi() {
  const repo = await seedRepository(new MemoryRepository());
  return createApp({ config: loadConfig({ NODE_ENV: "test" }), repo, staticDir: builtUi });
}

describe("serving the built interface", () => {
  it("answers the root with the interface, not the JSON advertisement", async () => {
    const response = await request(await appWithUi()).get("/");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.text).toContain("<div id=\"root\"></div>");
  });

  it("answers a cold deep link with the same interface, so a pasted URL works", async () => {
    const response = await request(await appWithUi()).get("/courses/course_es_a1");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.text).toContain("<div id=\"root\"></div>");
  });

  it("serves built assets with a cacheable content type", async () => {
    const response = await request(await appWithUi()).get("/assets/app.js");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("javascript");
  });

  it("still answers an unknown API path with the JSON 404 envelope", async () => {
    const response = await request(await appWithUi()).get("/api/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body.error.code).toBe("not_found");
  });

  it("keeps the API advertisement when there is no built interface", async () => {
    const repo = await seedRepository(new MemoryRepository());
    const response = await request(createApp({ config: loadConfig({ NODE_ENV: "test" }), repo })).get("/");

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBeTypeOf("string");
  });
});
