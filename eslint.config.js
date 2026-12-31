import js from "@eslint/js";
import vitest from "@vitest/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import { createNodeResolver, importX } from "eslint-plugin-import-x";
import tseslint from "typescript-eslint";
import local from "./eslint/local-rules.js";

const tests = "**/*.test.{ts,tsx}";
const workspaces = [
  "packages/core",
  "packages/ui",
  "packages/providers",
  "packages/harnesses",
  "apps/desktop",
];

const electron = { group: ["electron", "electron/*"], message: "No Electron." };
const react = {
  group: ["react", "react/*", "react-dom", "react-dom/*"],
  message: "No React.",
};
const workspaceExceptCore = {
  group: ["@foreman-app/*", "!@foreman-app/core"],
  message: "Only @foreman-app/core may be imported here.",
};

const restrictImports = (...patterns) => ({
  "@typescript-eslint/no-restricted-imports": ["error", { patterns }],
});

export default defineConfig(
  globalIgnores(["**/out/", "**/.tsbuild/", "coverage/", "test-results/"]),
  { linterOptions: { reportUnusedDisableDirectives: "error" } },
  js.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
  },
  {
    files: ["**/*.js"],
    languageOptions: { globals: { console: "readonly", process: "readonly" } },
  },

  // Every file declares what it imports, and packages import each other by name.
  {
    plugins: { "import-x": importX },
    settings: {
      "import-x/resolver-next": [
        createNodeResolver({ extensions: [".ts", ".tsx", ".js"] }),
      ],
    },
    rules: {
      "import-x/no-relative-packages": "error",
      "import-x/no-extraneous-dependencies": ["error", { includeTypes: true }],
    },
  },
  // Tests may also use the root's test tools.
  ...workspaces.map((workspace) => ({
    files: [`${workspace}/**/*.test.{ts,tsx}`],
    rules: {
      "import-x/no-extraneous-dependencies": [
        "error",
        {
          includeTypes: true,
          packageDir: [
            `${import.meta.dirname}/${workspace}`,
            import.meta.dirname,
          ],
        },
      ],
    },
  })),

  // Dependency direction (ADR 0003, 0005).
  {
    files: ["packages/core/src/**"],
    rules: {
      "import-x/no-nodejs-modules": "error",
      ...restrictImports(electron, react, {
        group: ["@foreman-app/*"],
        message: "core imports no workspace package.",
      }),
    },
  },
  {
    files: ["packages/ui/src/**"],
    rules: {
      "import-x/no-nodejs-modules": "error",
      ...restrictImports(electron, workspaceExceptCore, {
        group: ["@foreman-app/core"],
        allowTypeImports: true,
        message: "ui imports only types from core.",
      }),
    },
  },
  {
    files: ["packages/{providers,harnesses}/src/**"],
    rules: restrictImports(electron, react, workspaceExceptCore),
  },
  {
    files: ["apps/desktop/src/renderer/**"],
    rules: {
      "import-x/no-nodejs-modules": "error",
      ...restrictImports(electron, {
        group: ["**/main/**", "**/preload/**"],
        message: "The renderer reaches the main process only through IPC.",
      }),
    },
  },

  // Shallow-test bans (ADR 0012). eslint/test-bans.test.ts proves each fires.
  {
    files: [tests],
    plugins: { vitest, local },
    rules: {
      "vitest/expect-expect": ["error", { assertFunctionNames: ["expect"] }],
      "vitest/valid-expect": "error",
      "vitest/no-conditional-expect": "error",
      "vitest/no-disabled-tests": "error",
      "vitest/no-focused-tests": "error",
      "local/no-constant-assertion": "error",
      "local/no-mock-subject": "error",
      "local/no-snapshot-only-test": "error",
    },
  },
);
