// simctl-keeps-file.test.ts: a failed Android capture must not touch a file that is already at the path.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

test("a failed Android capture leaves an existing file as it was", async () => {
  // The logger writes two levels above its own file, so a copy in a temp dir keeps the real log clean.
  const root = mkdtempSync(join(tmpdir(), "pebble-simctl-keep-"));
  const path = process.env.PATH;
  try {
    for (const dir of ["lib", "wrappers"]) {
      cpSync(fileURLToPath(new URL(`../${dir}/`, import.meta.url)), join(root, "dist", dir), { recursive: true });
    }
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    writeFileSync(join(root, "adb"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
    const copy = (await import(
      pathToFileURL(join(root, "dist", "wrappers", "simctl.js")).href
    )) as typeof import("./simctl.js");

    process.env.PATH = `${root}:${path ?? ""}`;
    const out = join(root, "notes.txt");
    writeFileSync(out, "keep me");
    assert.equal(copy.simctlScreenshot("android", out).ok, false);
    assert.equal(readFileSync(out, "utf8"), "keep me");
    assert.equal(existsSync(`${out}.part`), false, "no half-made file is left behind");
  } finally {
    if (path === undefined) delete process.env.PATH;
    else process.env.PATH = path;
    rmSync(root, { recursive: true, force: true });
  }
});
