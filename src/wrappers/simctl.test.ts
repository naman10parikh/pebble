// simctl.test.ts: the Android screenshot path is data, never shell code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

test("an Android screenshot path with shell syntax is used as it is, not run", async () => {
  // The logger writes two levels above its own file, so a copy in a temp dir keeps the real log clean.
  const root = mkdtempSync(join(tmpdir(), "pebble-simctl-"));
  const path = process.env.PATH;
  try {
    for (const dir of ["lib", "wrappers"]) {
      cpSync(fileURLToPath(new URL(`../${dir}/`, import.meta.url)), join(root, "dist", dir), { recursive: true });
    }
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    writeFileSync(join(root, "adb"), "#!/bin/sh\nprintf '\\211PNG\\r\\n\\032\\n'\n", { mode: 0o755 });
    const copy = (await import(
      pathToFileURL(join(root, "dist", "wrappers", "simctl.js")).href
    )) as typeof import("./simctl.js");

    process.env.PATH = `${root}:${path ?? ""}`;
    const out = join(root, "a$(echo x).png");
    assert.equal(copy.simctlScreenshot("android", out).ok, true);
    assert.ok(existsSync(out), "the picture is at the exact path that was asked for");
    assert.equal(existsSync(join(root, "ax.png")), false, "the shell did not run the text in the path");
  } finally {
    if (path === undefined) delete process.env.PATH;
    else process.env.PATH = path;
    rmSync(root, { recursive: true, force: true });
  }
});
