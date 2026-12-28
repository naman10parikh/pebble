// runs.test.ts: a log line that is JSON but no run must not stop `pebble runs`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

test("pebble runs skips a line that holds no run", async () => {
  // The log is found two levels above the code, so a copy in a temp dir keeps the real log out of it.
  const root = mkdtempSync(join(tmpdir(), "pebble-runs-"));
  try {
    cpSync(fileURLToPath(new URL("..", import.meta.url)), join(root, "dist"), { recursive: true });
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    mkdirSync(join(root, "logs"));
    writeFileSync(join(root, "logs", "runs.jsonl"), 'null\n{"cmd":"doctor","status":"ok"}\n5\n"text"\n[1]\n{torn\n');
    const { readRuns, runRuns } = (await import(pathToFileURL(join(root, "dist", "commands", "runs.js")).href)) as typeof import("./runs.js");
    assert.deepEqual(readRuns(), [{ cmd: "doctor", status: "ok" }]);
    assert.equal(runRuns(), 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
