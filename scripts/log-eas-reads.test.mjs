// scripts/log-eas-reads.test.mjs: the EAS run logger skips reads and still logs real builds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HOOK = fileURLToPath(new URL("../hooks/posttooluse-log-eas.sh", import.meta.url));

test("list and view calls are not logged as builds or updates", () => {
  const root = mkdtempSync(join(tmpdir(), "pebble-reads-"));
  const log = join(root, "logs", "runs.jsonl");
  const run = (command) =>
    spawnSync("bash", [HOOK], {
      input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, tool_response: { stdout: "" } }),
      env: { ...process.env, CLAUDE_PROJECT_DIR: root },
      encoding: "utf8",
    });
  try {
    run("npx eas-cli build:list --limit 5 --json --non-interactive");
    run("npx eas-cli@20.1.0 build:view abc --json");
    run("eas update:list --branch main --limit 1 --json --non-interactive");
    assert.equal(existsSync(log), false, "a read writes no line");

    run("eas build --platform ios --non-interactive && eas build:list --json --non-interactive");
    const rows = readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.deepEqual(rows.map((r) => r.cmd), ["eas build --platform ios"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
