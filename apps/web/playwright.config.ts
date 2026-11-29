// Uçtan uca testler (ADR-032). Çalıştırma: docs/setup.md → "Uçtan uca test".
//   pnpm --filter @lokale/web e2e                        → yerel dev sunucusu (yoksa başlatır)
//   E2E_BASE_URL=https://... pnpm --filter @lokale/web e2e → yayındaki adrese karşı (deploy sonrası)
import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
// Sistemde Chromium varsa onu kullan (Debian: /usr/bin/chromium); yoksa `pnpm exec playwright install chromium`.
const systemChromium = process.env.E2E_CHROMIUM ?? (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
const launchOptions = systemChromium ? { executablePath: systemChromium } : {};

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions,
  },
  projects: [
    { name: "masaustu", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, launchOptions } },
    { name: "telefon", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, launchOptions } },
  ],
  // E2E_BASE_URL verilmediyse yerel dev sunucusunu kullan; açık değilse başlat.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "pnpm dev", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
