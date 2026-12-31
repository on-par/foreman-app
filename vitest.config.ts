import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "{packages,apps}/*/src/**/*.test.{ts,tsx}",
      "eslint/**/*.test.ts",
    ],
    coverage: {
      provider: "v8",
      include: ["packages/{core,providers,harnesses}/src/**/*.ts"],
      exclude: ["**/*.test.ts", "**/fixtures/**"],
      thresholds: { lines: 80 },
    },
  },
});
