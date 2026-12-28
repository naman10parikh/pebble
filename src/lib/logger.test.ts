// logger.test.ts: the run log hides keys, and keeps the names that only look like one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

test("the run log keeps an app named task-list and hides every key", async () => {
  // The logger writes two levels above its own file, so a copy in a temp dir keeps the real log clean.
  const root = mkdtempSync(join(tmpdir(), "pebble-logger-"));
  try {
    cpSync(fileURLToPath(new URL("./logger.js", import.meta.url)), join(root, "dist", "lib", "logger.js"));
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    const { logRun, RUNS_LOG_PATH } = (await import(
      pathToFileURL(join(root, "dist", "lib", "logger.js")).href
    )) as typeof import("./logger.js");
    const cases = [
      ["init ./task-list --sdk 58", "init ./task-list --sdk 58"],
      ["build --platform ios --profile kiosk-mode", "build --platform ios --profile kiosk-mode"],
      ["init ./webb_app --sdk 58", "init ./webb_app --sdk 58"],
      ["init ./sk-ant-api03-abc --sdk 58", "init ./[redacted] --sdk 58"],
      ["update --channel k%3Dsk-ant-api03-abc", "update --channel k%3D[redacted]"],
      ["update --channel GITHUB_PERSONAL_ACCESS_TOKEN=abc", "update --channel GITHUB_PERSONAL_ACCESS_TOKEN=[redacted]"],
      ["update --channel CLAUDE_CODE_OAUTH_TOKEN=abc", "update --channel CLAUDE_CODE_OAUTH_TOKEN=[redacted]"],
    ] as const;
    for (const [cmd] of cases) logRun({ cmd, durationMs: 1, status: "ok" });
    const rows = readFileSync(RUNS_LOG_PATH, "utf8").trim().split("\n").map((line) => (JSON.parse(line) as { cmd: string }).cmd);
    assert.deepEqual(rows, cases.map(([, logged]) => logged));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
