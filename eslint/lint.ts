import { ESLint } from "eslint";
import tseslint from "typescript-eslint";

// The real config, minus type information: the linted files do not exist.
const eslint = new ESLint({
  overrideConfig: [tseslint.configs.disableTypeChecked],
});

// Load the config and its plugins here, outside any test's timeout.
await eslint.calculateConfigForFile("packages/core/src/index.ts");

/** The ids of the rules the repo's own config reports for `code` at `filePath`. */
export async function lint(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  if (!result) throw new Error(`${filePath} is ignored by ESLint`);
  return result.messages.map((message) => message.ruleId ?? message.message);
}
