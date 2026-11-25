import { describe, expect, it } from "vitest";
import { assertConfigUsable, loadConfig } from "../../src/config.js";

describe("loadConfig", () => {
  it("boots with no environment at all, which a stranger cloning the repo relies on", () => {
    const config = loadConfig({});

    expect(config).toMatchObject({
      nodeEnv: "development",
      port: 4000,
      storage: "memory",
      databaseUrl: null,
      isProduction: false,
      demoMode: false
    });
    expect(() => assertConfigUsable(config)).not.toThrow();
  });

  it("only accepts the postgres storage when a DATABASE_URL is present", () => {
    const config = loadConfig({ STORAGE: "postgres" });

    expect(config.storage).toBe("postgres");
    expect(() => assertConfigUsable(config)).toThrow(/DATABASE_URL/);
    expect(() => assertConfigUsable(loadConfig({ STORAGE: "postgres", DATABASE_URL: "postgres://x" }))).not.toThrow();
  });

  it("refuses the development session secret in production", () => {
    expect(() => assertConfigUsable(loadConfig({ NODE_ENV: "production" }))).toThrow(/SESSION_SECRET/);
    expect(() =>
      assertConfigUsable(loadConfig({ NODE_ENV: "production", SESSION_SECRET: "a-real-secret-value" }))
    ).not.toThrow();
  });

  it("reads port, body limit and the demo flag from the environment", () => {
    const config = loadConfig({ PORT: "8080", BODY_LIMIT: "2mb", DEMO_MODE: "TRUE" });

    expect(config.port).toBe(8080);
    expect(config.bodyLimit).toBe("2mb");
    expect(config.demoMode).toBe(true);
  });

  it("ignores an unknown storage value instead of guessing", () => {
    expect(loadConfig({ STORAGE: "sqlite" }).storage).toBe("memory");
  });
});
