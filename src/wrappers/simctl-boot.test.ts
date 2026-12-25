// simctl-boot.test.ts: with no simulator running, the iOS screenshot boots one first, as the help text says.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// A fake xcrun with one iPhone that is shut down. The screenshot works only after that iPhone was booted.
const FAKE_XCRUN = `#!/bin/sh
here=$(dirname "$0")
case "$2" in
  list) echo '{"devices":{"iOS":[{"udid":"TV1","name":"Apple TV","state":"Shutdown"},{"udid":"U1","name":"iPhone 17","state":"Shutdown"}]}}' ;;
  bootstatus) if [ "$3" = U1 ]; then touch "$here/booted"; fi ;;
  io) if [ -f "$here/booted" ]; then echo picture > "$5"; else echo "No devices are booted." >&2; exit 1; fi ;;
  *) echo "No devices are booted." >&2; exit 1 ;;
esac
`;

test("an iOS screenshot boots an iPhone when no simulator is running", async () => {
  // The logger writes two levels above its own file, so a copy in a temp dir keeps the real log clean.
  const root = mkdtempSync(join(tmpdir(), "pebble-boot-"));
  const path = process.env.PATH;
  try {
    for (const dir of ["lib", "wrappers"]) {
      cpSync(fileURLToPath(new URL(`../${dir}/`, import.meta.url)), join(root, "dist", dir), { recursive: true });
    }
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    writeFileSync(join(root, "xcrun"), FAKE_XCRUN, { mode: 0o755 });
    const copy = (await import(
      pathToFileURL(join(root, "dist", "wrappers", "simctl.js")).href
    )) as typeof import("./simctl.js");

    process.env.PATH = `${root}:${path ?? ""}`;
    const out = join(root, "boot.png");
    const res = copy.simctlScreenshot("ios", out);
    assert.equal(res.ok, true, res.message);
    assert.ok(existsSync(out), "the picture was saved");
  } finally {
    if (path === undefined) delete process.env.PATH;
    else process.env.PATH = path;
    rmSync(root, { recursive: true, force: true });
  }
});
