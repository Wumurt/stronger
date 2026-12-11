import { defineConfig, devices } from "@playwright/test";
import { join } from "node:path";

const port = Number(process.env.SILNEE_PORT || 4173);
const baseURL = "http://127.0.0.1:" + port;
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.js",
  fullyParallel: false,
  workers: 1,
  timeout: 35000,
  reporter: "line",
  outputDir: join(
    process.env.SILNEE_TEST_ARTIFACTS || "test-results",
    "playwright",
  ),
  use: { baseURL, acceptDownloads: true },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        launchOptions: {
          executablePath: process.env.SILNEE_FIREFOX_EXECUTABLE,
        },
      },
    },
    {
      name: "webkit",
      use: {
        ...devices["iPhone 13"],
        defaultBrowserType: "webkit",
        launchOptions: { executablePath: process.env.SILNEE_WEBKIT_EXECUTABLE },
      },
    },
  ],
  webServer: {
    command: "node scripts/serve.mjs --test-mode",
    url: baseURL + "/stronger/",
    reuseExistingServer: false,
    gracefulShutdown: { signal: "SIGTERM", timeout: 3000 },
  },
});
