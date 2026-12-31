import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          include: [
            "{packages,apps}/*/src/**/*.test.ts",
            "eslint/**/*.test.ts",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "dom",
          include: ["{packages,apps}/*/src/**/*.test.tsx"],
          environment: "jsdom",
          setupFiles: ["./vitest.dom-setup.ts"],
          // Primer's modules import CSS, which Node cannot load.
          server: { deps: { inline: [/@primer\/react/] } },
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["packages/{core,providers,harnesses}/src/**/*.ts"],
      exclude: ["**/*.test.ts", "**/fixtures/**"],
      thresholds: { lines: 80 },
    },
  },
});
