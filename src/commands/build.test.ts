// build.test.ts — `pebble build` prints the build id, and never claims success without one.
// No network: a fake `npx` on PATH stands in for eas-cli.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

test("runBuild exits 0 with the ids, 1 without an id, and passes on an EAS failure", () => {
  // The logger writes two levels above its own file, so a copy in a temp dir keeps the real log clean.
  const root = mkdtempSync(join(tmpdir(), "pebble-build-"));
  try {
    cpSync(fileURLToPath(new URL("..", import.meta.url)), join(root, "dist"), { recursive: true });
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    const url = pathToFileURL(join(root, "dist", "commands", "build.js")).href;
    const script = `import { runBuild } from ${JSON.stringify(url)}; process.exitCode = runBuild("all", "preview");`;
    const build = (easOutput: string, easCode = 0) => {
      writeFileSync(join(root, "npx"), `#!/bin/sh\necho '${easOutput}'\nexit ${easCode}\n`, { mode: 0o755 });
      return spawnSync(process.execPath, ["--input-type=module", "-e", script], {
        encoding: "utf8",
        env: { ...process.env, PATH: `${root}:${process.env.PATH ?? ""}` },
      });
    };

    const fired = build('[{"id":"a1"},{"id":"b2"}]');
    assert.equal(fired.status, 0, fired.stderr);
    assert.match(fired.stdout, /fired a1, b2/);

    for (const output of ["[]", "not json"]) {
      const unconfirmed = build(output);
      assert.equal(unconfirmed.status, 1, output);
      assert.match(unconfirmed.stderr, /no build id/);
      assert.doesNotMatch(unconfirmed.stdout, /pebble build: fired/);
    }

    const failed = build("boom", 3);
    assert.equal(failed.status, 3);
    // with --platform all, one build may have started before the other one failed
    assert.match(failed.stderr, /build:list.* before you fire it again/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
