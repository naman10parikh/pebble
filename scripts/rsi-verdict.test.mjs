// rsi-verdict.test.mjs: the nightly proposal never claims a match with npm when npm could not be read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

test("an unreachable npm gives a not-checked verdict, not a no-drift one", () => {
  // The runner writes next to its own folder, so a copy in a temp dir keeps the real brain clean.
  const root = mkdtempSync(join(tmpdir(), "pebble-rsi-"));
  try {
    mkdirSync(join(root, "workflows"));
    const runner = join(root, "workflows", "rsi.workflow.js");
    cpSync(fileURLToPath(new URL("../workflows/rsi.workflow.js", import.meta.url)), runner);
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    writeFileSync(join(root, "npm"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });

    const res = spawnSync(process.execPath, [runner], { encoding: "utf8", env: { PATH: root } });
    assert.equal(res.status, 0, res.stderr);

    const research = join(root, "brain", "research");
    const text = readFileSync(join(research, readdirSync(research)[0]), "utf8");
    assert.doesNotMatch(text, /brain matches npm/);
    assert.doesNotMatch(text, /No version drift this run/);
    assert.match(text, /NOT CHECKED/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
