export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  port: number;
  storage: "memory" | "postgres";
  databaseUrl: string | null;
  sessionSecret: string;
  sessionCookieName: string;
  isProduction: boolean;
  bodyLimit: string;
  demoMode: boolean;
}

function bool(value: string | undefined, fallback = false): boolean {
  if (value === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

/**
 * Configuration comes from the environment only. Defaults are chosen so the app boots
 * with no .env file at all (a stranger can clone and run it), which AGENTS.md §6 requires.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = (env.NODE_ENV ?? "development") as AppConfig["nodeEnv"];
  const storage = env.STORAGE === "postgres" ? "postgres" : "memory";
  return {
    nodeEnv,
    port: Number(env.PORT ?? 4000),
    storage,
    databaseUrl: env.DATABASE_URL ?? null,
    sessionSecret: env.SESSION_SECRET ?? "development-only-session-secret-change-me",
    sessionCookieName: env.SESSION_COOKIE_NAME ?? "sayso_sid",
    isProduction: nodeEnv === "production",
    bodyLimit: env.BODY_LIMIT ?? "1mb",
    demoMode: bool(env.DEMO_MODE)
  };
}

export function assertConfigUsable(config: AppConfig): void {
  if (config.storage === "postgres" && !config.databaseUrl) {
    throw new Error("STORAGE=postgres requires DATABASE_URL");
  }
  if (config.isProduction && config.sessionSecret === "development-only-session-secret-change-me") {
    throw new Error("SESSION_SECRET must be set in production");
  }
}
