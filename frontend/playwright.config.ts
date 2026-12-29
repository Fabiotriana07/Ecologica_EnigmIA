import { defineConfig, devices } from "@playwright/test";

/**
 * E2E con un backend propio (puerto 8001) sobre una BD aparte (`backend/data/e2e.db`) que se
 * recrea con la semilla demo en cada corrida; no toca la base de desarrollo.
 *
 * `UV_CMD` permite usar `python -m uv` cuando `uv` no está en el PATH.
 */
const API_PORT = 8001;
const WEB_PORT = 5174;
const UV = process.env.UV_CMD ?? "uv";
const isCI = Boolean(process.env.CI);

const API_URL = `http://127.0.0.1:${API_PORT}`; // también en e2e/helpers.ts
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: isCI ? 1 : 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: WEB_URL,
    locale: "es-CO",
    timezoneId: "America/Bogota",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: `${UV} run python -m scripts.seed --reset && ${UV} run uvicorn app.main:app --host 127.0.0.1 --port ${API_PORT}`,
      cwd: "../backend",
      url: `${API_URL}/api/v1/health`,
      timeout: 240_000,
      reuseExistingServer: false,
      stdout: "ignore",
      env: {
        ENV: "test",
        DATABASE_URL: "sqlite:///./data/e2e.db",
        MEDIA_DIR: "./data/e2e-media",
        SECRET_KEY: "clave-solo-para-e2e-suficientemente-larga-0123456789",
        FRONTEND_ORIGIN: WEB_URL,
        RATE_LIMIT_ENABLED: "false",
        RUN_JOBS: "false",
        REQUIRE_EMAIL_VERIFICATION: "true",
        EMAIL_BACKEND: "console",
        ADMIN_EMAIL: "admin@example.com",
        ADMIN_PASSWORD: "Admin12345!",
      },
    },
    {
      command: `npx vite --host 127.0.0.1 --port ${WEB_PORT} --strictPort --bypass-lock`,
      url: WEB_URL,
      timeout: 120_000,
      reuseExistingServer: false,
      env: { API_PROXY_TARGET: API_URL },
    },
  ],
});
