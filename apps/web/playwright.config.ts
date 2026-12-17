import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run the real stack: an API backed by an in-memory MongoDB (port 4010), the Vite dev server
 * (port 5180) and a tiny fixture site (port 4020) that stands in for "a web page worth saving".
 * First run: `npx playwright install chromium` (and mongodb-memory-server downloads a mongod binary).
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:5180", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node apps/web/e2e/fixture-server.mjs",
      cwd: "../..",
      url: "http://127.0.0.1:4020/health",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "npm run e2e:server -w @recall/api",
      cwd: "../..",
      url: "http://localhost:4010/api/health",
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
    },
    {
      command: "npm run dev -w @recall/web -- --port 5180 --strictPort",
      cwd: "../..",
      url: "http://localhost:5180",
      env: { VITE_API_URL: "http://localhost:4010" },
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
