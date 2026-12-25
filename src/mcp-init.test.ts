// mcp-init.test.ts: pebble_init over MCP leaves the same eas.json as the CLI init.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

test("pebble_init writes eas.json into the new app", async () => {
  // The logger writes above its own file, so a copy in a temp dir keeps the real log clean.
  const root = mkdtempSync(join(tmpdir(), "pebble-mcp-init-"));
  const path = process.env.PATH;
  try {
    cpSync(fileURLToPath(new URL(".", import.meta.url)), join(root, "dist"), { recursive: true });
    symlinkSync(fileURLToPath(new URL("../node_modules", import.meta.url)), join(root, "node_modules"));
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    // Stands in for `npx create-expo-app@latest <dir> ...`: it only makes the directory.
    writeFileSync(join(root, "npx"), '#!/bin/sh\nmkdir -p "$2"\n', { mode: 0o755 });
    const copy = (await import(
      pathToFileURL(join(root, "dist", "mcp-server.js")).href
    )) as typeof import("./mcp-server.js");

    process.env.PATH = `${root}:${path ?? ""}`;
    const app = join(root, "app");
    const res = copy.callTool("pebble_init", { dir: app, sdk: 56 }) as { structuredContent: { ok: boolean } };
    assert.equal(res.structuredContent.ok, true);
    assert.ok(existsSync(join(app, "eas.json")), "eas.json is in the new app");
  } finally {
    if (path === undefined) delete process.env.PATH;
    else process.env.PATH = path;
    rmSync(root, { recursive: true, force: true });
  }
});
