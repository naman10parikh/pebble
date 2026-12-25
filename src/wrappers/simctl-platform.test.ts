// simctl-platform.test.ts: an unknown platform is refused, never captured as iOS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

test("a platform other than ios or android is refused before anything is captured", async () => {
  // The logger writes two levels above its own file, so a copy in a temp dir keeps the real log clean.
  const root = mkdtempSync(join(tmpdir(), "pebble-platform-"));
  const path = process.env.PATH;
  try {
    for (const dir of ["lib", "wrappers"]) {
      cpSync(fileURLToPath(new URL(`../${dir}/`, import.meta.url)), join(root, "dist", dir), { recursive: true });
    }
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    // A stand-in xcrun that always succeeds, like a Mac with a booted simulator.
    const called = join(root, "called");
    writeFileSync(join(root, "xcrun"), `#!/bin/sh\n: > "${called}"\n`, { mode: 0o755 });
    const copy = (await import(
      pathToFileURL(join(root, "dist", "wrappers", "simctl.js")).href
    )) as typeof import("./simctl.js");
    process.env.PATH = `${root}:${path ?? ""}`;

    for (const raw of ["Android", "iOS", ""]) {
      const res = copy.simctlScreenshot(raw as "ios", join(root, "out.png"));
      assert.equal(res.ok, false, `platform "${raw}"`);
      assert.match(res.message, /must be ios or android/);
    }
    assert.equal(existsSync(called), false, "the simulator was never touched");

    assert.equal(copy.simctlScreenshot("ios", join(root, "out.png")).ok, true);
    assert.equal(existsSync(called), true, "ios still captures");
  } finally {
    if (path === undefined) delete process.env.PATH;
    else process.env.PATH = path;
    rmSync(root, { recursive: true, force: true });
  }
});
