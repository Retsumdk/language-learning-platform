import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { loadConfig } from "../../src/config.js";
import { MemoryRepository } from "../../src/repo/memory.js";
import { seedRepository } from "../../src/seed/seed.js";

/** A stand-in for `frontend/dist`: the shell plus one hashed asset, exactly what Vite emits. */
function builtApp() {
  const dir = mkdtempSync(path.join(tmpdir(), "sayso-spa-"));
  mkdirSync(path.join(dir, "assets"));
  writeFileSync(path.join(dir, "index.html"), "<!doctype html><html><body><div id=\"root\"></div></body></html>");
  writeFileSync(path.join(dir, "assets", "app-abc123.js"), "console.log('bundle');");
  return dir;
}

async function app(staticDir?: string) {
  const repo = await seedRepository(new MemoryRepository());
  return createApp({ config: loadConfig({ NODE_ENV: "test" }), repo, staticDir });
}

describe("serving the built single-page app", () => {
  it("answers the shell at the root and on a cold deep link", async () => {
    const server = await app(builtApp());

    for (const route of ["/", "/courses", "/courses/course_es_a1", "/onboarding"]) {
      const response = await request(server).get(route);
      expect(response.status, route).toBe(200);
      expect(response.text, route).toContain('<div id="root"></div>');
      expect(response.headers["content-type"], route).toContain("text/html");
    }
  });

  it("serves the hashed asset from disk", async () => {
    const response = await request(await app(builtApp())).get("/assets/app-abc123.js");

    expect(response.status).toBe(200);
    expect(response.text).toBe("console.log('bundle');");
  });

  it("never answers an unknown API route with the shell", async () => {
    const response = await request(await app(builtApp())).get("/api/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("not_found");
    expect(response.text).not.toContain("id=\"root\"");
  });

  it("keeps the JSON advertisement when no build is present", async () => {
    const response = await request(await app()).get("/");

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBeTypeOf("string");
  });
});
