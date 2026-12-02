import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const CAPTCHA_FAILS_PORT = 3101;
const baseURL = `http://localhost:${PORT}`;
/** WebKit (motor de Safari) corre en CI. En local, con un navegador remoto: ver README. */
const WEBKIT_WS = process.env.WEBKIT_WS;

/**
 * Pruebas de punta a punta contra la compilación de PRODUCCIÓN y Supabase local.
 * `npm run test:e2e` reinicia antes la base local. Comparten una sola agenda
 * real, así que se ejecutan de una en una.
 */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  globalTeardown: "./tests/e2e/global-teardown.ts",
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0, // una prueba inestable se arregla, no se repite hasta que pase
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL,
    locale: "es-CO",
    timezoneId: "America/Bogota",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "sesion", testMatch: /auth\.setup\.ts/ },
    {
      name: "celular",
      // Densidad 1: Chromium emula mal la densidad dentro del marco de Turnstile y lo dibuja diminuto.
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 },
      dependencies: ["sesion"],
    },
    { name: "escritorio", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, dependencies: ["sesion"] },
    ...(process.env.CI || WEBKIT_WS
      ? [{
          name: "safari",
          testMatch: /reserva-publica\.spec\.ts/, // lo que usan los clientes desde su iPhone
          use: {
            ...devices["iPhone 15"],
            ...(WEBKIT_WS ? { connectOptions: { wsEndpoint: WEBKIT_WS, exposeNetwork: "<loopback>" } } : {}),
          },
        }]
      : []),
  ],
  webServer: [
    {
      command: `npm run build && npm run start -- -p ${PORT}`,
      url: `${baseURL}/login`,
      env: { NEXT_PUBLIC_SITE_URL: baseURL },
      timeout: 240_000,
      reuseExistingServer: false,
    },
    {
      // Misma compilación, con la clave oficial de Cloudflare que SIEMPRE rechaza el captcha.
      command: `npm run start -- -p ${CAPTCHA_FAILS_PORT}`,
      url: `http://localhost:${CAPTCHA_FAILS_PORT}/login`,
      env: { TURNSTILE_SECRET_KEY: "2x0000000000000000000000000000000AA" },
      reuseExistingServer: false,
    },
  ],
});
