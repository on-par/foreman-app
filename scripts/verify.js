import { spawnSync } from "node:child_process";

const steps = [
  "typecheck",
  "lint",
  "format:check",
  "test",
  "build",
  "test:e2e",
];

for (const step of steps) {
  console.log(`\nverify: ${step}`);
  const { status, signal, error } = spawnSync("npm", ["run", step], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (status !== 0) {
    const reason = error?.code ?? signal ?? `exit ${status}`;
    console.error(
      `\nverify: "${step}" failed (${reason}). Rerun it alone with: npm run ${step}`,
    );
    process.exit(1);
  }
}
console.log("\nverify: all steps passed");
