// scripts/log-eas-failure.test.mjs — a failed raw eas call reaches logs/runs.jsonl as an error.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = fileURLToPath(new URL("..", import.meta.url));

test("the wired failure hook logs a failed eas build as an error", () => {
  const settings = JSON.parse(readFileSync(join(REPO, ".claude", "settings.json"), "utf8"));
  const commands = (settings.hooks.PostToolUseFailure ?? []).flatMap((m) => m.hooks.map((h) => h.command));
  assert.equal(commands.length, 1, "the logger is wired to PostToolUseFailure");

  // The hook logs under CLAUDE_PROJECT_DIR, so a temp copy keeps the real log clean.
  const root = mkdtempSync(join(tmpdir(), "pebble-fail-"));
  try {
    cpSync(join(REPO, "hooks"), join(root, "hooks"), { recursive: true });
    const input = JSON.stringify({
      hook_event_name: "PostToolUseFailure",
      tool_name: "Bash",
      tool_input: { command: "eas build --platform ios --profile preview --non-interactive" },
      error: "Exit code 1\nbuild failed",
    });
    const env = { ...process.env, CLAUDE_PROJECT_DIR: root };
    assert.equal(spawnSync("bash", ["-c", commands[0]], { input, env, encoding: "utf8" }).status, 0);
    const row = JSON.parse(readFileSync(join(root, "logs", "runs.jsonl"), "utf8").trim());
    assert.equal(row.cmd, "eas build --platform ios");
    assert.equal(row.status, "error");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
