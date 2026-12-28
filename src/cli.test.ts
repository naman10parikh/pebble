// cli.test.ts: the CLI refuses an argument it does not know, so nothing runs in the wrong folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

test("an extra argument is refused, not dropped", () => {
  // A copy in a temp dir keeps the real run log clean, and a stand-in npx keeps a real build from starting.
  const root = mkdtempSync(join(tmpdir(), "pebble-cli-"));
  try {
    cpSync(fileURLToPath(new URL(".", import.meta.url)), join(root, "dist"), { recursive: true });
    symlinkSync(fileURLToPath(new URL("../node_modules", import.meta.url)), join(root, "node_modules"));
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    writeFileSync(join(root, "npx"), '#!/bin/sh\necho "$*" >> "${0%/*}/started.txt"\n', { mode: 0o755 });
    const pebble = (...args: string[]) =>
      spawnSync(process.execPath, [join(root, "dist", "cli.js"), ...args], { encoding: "utf8", env: { PATH: root } });

    for (const args of [
      ["doctor", "./my-app"],
      ["build", "--platform", "ios", "--profile", "preview", "./my-app"],
      ["submit", "--platform", "ios", "./my-app"],
      ["update", "--channel", "x", "--environment", "preview", "-m", "fix", "the", "login"],
    ]) {
      const res = pebble(...args);
      assert.equal(res.status, 1, args.join(" "));
      assert.match(res.stderr, /too many arguments/);
    }
    assert.ok(!existsSync(join(root, "started.txt")), "a refused call started a tool");
    assert.equal(pebble("doctor").status, 0, "the same call without the extra argument runs");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
