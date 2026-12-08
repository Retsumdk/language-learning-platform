import { defineConfig, devices } from "@playwright/test";

/**
 * The demo build's own browser suite. `npm run e2e` drives the Node app; this drives what GitHub
 * Pages actually serves — `frontend/dist-demo` under `/language-learning-demo/`, with the static
 * API shim answering in the tab. Separated because the demo is the artifact a client clicks and it
 * had no test of its own: the D-102 notice bar covered the quiz submit for a whole delivery round
 * without a single check noticing.
 */
const PORT = Number(process.env.DEMO_PORT ?? 4311);
const ORIGIN = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "tests/demo-e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: ORIGIN,
    trace: "retain-on-failure",
    screenshot: "only-on-failure"
  },
  projects: [
    {
      name: "laptop-1280x633",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 633 }
      }
    }
  ],
  webServer: {
    command: `npm run build:demo -w frontend && node frontend/scripts/serve-demo.mjs ${PORT}`,
    url: `${ORIGIN}/language-learning-demo/`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    stdout: "pipe",
    stderr: "pipe"
  }
});
