import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createApp } from "./app.js";
import { loadConfig, assertConfigUsable } from "./config.js";
import { MemoryRepository } from "./repo/memory.js";
import { seedRepository } from "./seed/seed.js";

const config = loadConfig();
assertConfigUsable(config);

const repo = new MemoryRepository();
if (config.storage === "memory") {
  await seedRepository(repo);
}

/** `backend/dist/server.js` → `frontend/dist`, so `npm start` serves the API and the built UI. */
const here = path.dirname(fileURLToPath(import.meta.url));
const staticDir = path.resolve(here, "../../frontend/dist");

const app = createApp({ config, repo, staticDir });
const server = app.listen(config.port, () => {
  console.log(
    `API listening on http://localhost:${config.port} (storage: ${repo.kind}, ui: ${existsSync(path.join(staticDir, "index.html")) ? "built" : "not built — run npm run build"})`
  );
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
