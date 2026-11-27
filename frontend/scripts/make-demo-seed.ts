/**
 * Build-time seed for the static demo.
 *
 * Run once (and whenever the curriculum changes) to bake the seeded rows — including the bcrypt hashes
 * for the two demo accounts — into `src/demo/seed.json`. Doing it here rather than in the browser keeps a
 * cold visit instant: the page parses JSON instead of spending seconds hashing passwords on the main thread.
 *
 *   bun scripts/make-demo-seed.ts
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MemoryRepository } from "../../backend/src/repo/memory.js";
import { seedRepository } from "../../backend/src/seed/seed.js";
import { takeSnapshot } from "../src/demo/snapshot.js";

const here = dirname(fileURLToPath(import.meta.url));
const repo = await seedRepository(new MemoryRepository());
const snapshot = takeSnapshot(repo);
const out = join(here, "..", "src", "demo", "seed.json");
writeFileSync(out, `${JSON.stringify(snapshot)}\n`);
const counts = Object.fromEntries(Object.entries(snapshot.rows).map(([key, rows]) => [key, rows.length]));
console.log(`wrote ${out}`);
console.log(JSON.stringify(counts));
