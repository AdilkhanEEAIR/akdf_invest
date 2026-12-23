import { defineConfig } from "@playwright/test";
import { E2E } from "./e2e/environment";

export default defineConfig({
  testDir: "./e2e",
  timeout: 240_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: E2E.frontendUrl,
    channel: process.env.E2E_BROWSER_CHANNEL ?? "chrome",
    locale: "ru-RU",
    timezoneId: "Asia/Bishkek",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node e2e/backend-server.mjs",
      url: `${E2E.backendUrl}/api/v1/health`,
      reuseExistingServer: process.env.E2E_REUSE === "1",
      timeout: 180_000,
      env: {
        APP_ENV: "development",
        LOG_LEVEL: "WARNING",
        DATABASE_URL: "sqlite:///./var/e2e/akdf.db",
        STORAGE_DIR: "./var/e2e/storage",
        LLM_MODE: "stub",
        RATE_LIMIT_ENABLED: "false",
        COOKIE_SECURE: "false",
        WORKER_MODE: "embedded",
        ALLOWED_ORIGINS: E2E.frontendUrl,
        FRONTEND_URL: E2E.frontendUrl,
        E2E_BACKEND_PORT: String(E2E.backendPort),
        E2E_STAFF_PASSWORD: E2E.staffPassword,
        E2E_ANALYST_EMAIL: E2E.analystEmail,
        E2E_BOARD_EMAILS: [E2E.boardEmail, E2E.secondBoardEmail, E2E.thirdBoardEmail].join(","),
        E2E_ADMIN_EMAIL: E2E.adminEmail,
      },
    },
    {
      command: `pnpm exec next build && pnpm exec next start --port ${String(E2E.frontendPort)}`,
      url: `${E2E.frontendUrl}/ru`,
      reuseExistingServer: process.env.E2E_REUSE === "1",
      timeout: 600_000,
      env: { BACKEND_URL: E2E.backendUrl, NEXT_DIST_DIR: ".next-e2e" },
    },
  ],
});
