import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: true,
  reporter: "list",
  timeout: 60_000,
});
