// scripts/serve.test.mjs — serve.sh rebuilds a stale dist/ and leaves a fresh one alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

test("serve.sh builds when a source file is newer than dist/cli.js", () => {
  const root = mkdtempSync(join(tmpdir(), "pebble-serve-"));
  const at = (...parts) => join(root, ...parts);
  try {
    for (const dir of ["scripts", "src/cockpit", "dist", "bin"]) mkdirSync(at(dir), { recursive: true });
    cpSync(fileURLToPath(new URL("./serve.sh", import.meta.url)), at("scripts", "serve.sh"));
    writeFileSync(at("src", "cockpit", "server.mjs"), "console.log('served');\n");
    writeFileSync(at("src", "cli.ts"), "");
    writeFileSync(at("dist", "cli.js"), "");
    writeFileSync(at("bin", "npm"), "#!/bin/sh\n: > built\n", { mode: 0o755 });
    const now = Date.now() / 1000;
    const serve = () => {
      rmSync(at("built"), { force: true });
      const env = { ...process.env, PATH: `${at("bin")}:${process.env.PATH}` };
      const res = spawnSync("bash", [at("scripts", "serve.sh")], { env, encoding: "utf8" });
      assert.match(res.stdout, /served/, res.stderr);
      return existsSync(at("built"));
    };

    utimesSync(at("src", "cli.ts"), now - 100, now - 100);
    utimesSync(at("dist", "cli.js"), now - 200, now - 200);
    assert.equal(serve(), true, "stale dist is rebuilt");

    utimesSync(at("dist", "cli.js"), now, now);
    assert.equal(serve(), false, "fresh dist is left alone");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
