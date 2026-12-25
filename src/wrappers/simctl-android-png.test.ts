// simctl-android-png.test.ts: adb exits 0 even when screencap fails, so the saved file must be a PNG.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

test("an Android capture that saved error text or nothing is a failure", async () => {
  // The logger writes two levels above its own file, so a copy in a temp dir keeps the real log clean.
  const root = mkdtempSync(join(tmpdir(), "pebble-simctl-png-"));
  const path = process.env.PATH;
  try {
    for (const dir of ["lib", "wrappers"]) {
      cpSync(fileURLToPath(new URL(`../${dir}/`, import.meta.url)), join(root, "dist", dir), { recursive: true });
    }
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    const copy = (await import(
      pathToFileURL(join(root, "dist", "wrappers", "simctl.js")).href
    )) as typeof import("./simctl.js");

    process.env.PATH = `${root}:${path ?? ""}`;
    for (const body of ["echo 'Failed to take screenshot'", "exit 0"]) {
      writeFileSync(join(root, "adb"), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
      const res = copy.simctlScreenshot("android", join(root, "out.png"));
      assert.equal(res.ok, false, `adb body: ${body}`);
      assert.match(res.message, /not a PNG/);
    }
  } finally {
    if (path === undefined) delete process.env.PATH;
    else process.env.PATH = path;
    rmSync(root, { recursive: true, force: true });
  }
});
