// log-eas-hook.test.ts: the PostToolUse hook logs a pinned eas-cli build together with its build id.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const BUILD_ID = "11111111-aaaa-4bbb-8ccc-222222222222";
const PROJECT_ID = "99999999-aaaa-4bbb-8ccc-888888888888";

test("the EAS log hook records the build id, pinned or not, and never the project id", () => {
  // dist-test/lib and src/lib are both two levels below the repo root.
  const hook = fileURLToPath(new URL("../../hooks/posttooluse-log-eas.sh", import.meta.url));
  const root = mkdtempSync(join(tmpdir(), "pebble-log-eas-"));
  try {
    const stdout = JSON.stringify([{ id: BUILD_ID, project: { id: PROJECT_ID } }], null, 2);
    const run = (command: string) =>
      spawnSync("bash", [hook], {
        input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, tool_response: { stdout, stderr: "" } }),
        encoding: "utf8",
        env: { ...process.env, CLAUDE_PROJECT_DIR: root },
      });
    run("npx eas-cli build --platform ios --json --non-interactive");
    run("npx eas-cli@20.1.0 build --platform ios --json --non-interactive");
    run("npx eas-cli build:list --json --non-interactive");

    const rows = readFileSync(join(root, "logs", "runs.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { cmd: string; eas_build_id?: string });
    assert.equal(rows.length, 3);
    for (const row of rows.slice(0, 2)) {
      assert.equal(row.cmd, "eas build --platform ios");
      assert.equal(row.eas_build_id, BUILD_ID);
    }
    assert.equal(rows[2]?.eas_build_id, undefined, "build:list only reads old builds");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
