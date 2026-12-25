// scripts/gate-chained.test.mjs — the PreToolUse gate checks every eas/expo call in a chained command.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HOOK = fileURLToPath(new URL("../hooks/pretooluse-mobile-gate.sh", import.meta.url));
const gate = (command) =>
  spawnSync("bash", [HOOK], { input: JSON.stringify({ tool_name: "Bash", tool_input: { command } }), encoding: "utf8" });

const BUILD = "eas build --platform ios --profile preview --non-interactive";
const UPDATE = "eas update --channel a --environment production --non-interactive";

test("a flag on one call does not cover the next call", () => {
  for (const command of [
    `${BUILD} && eas submit --platform ios --latest`,
    `${BUILD}\nnpx eas-cli@20.1.0 submit --platform ios --latest`,
    `${UPDATE} && eas update --channel b --non-interactive`,
  ]) {
    assert.equal(gate(command).status, 2, command);
  }
});

test("a chain where every call has its flags is allowed", () => {
  for (const command of [
    `${BUILD} && eas submit --platform ios --latest --non-interactive`,
    `eas update --channel a --message 'fix a; b' --environment production --non-interactive && ${BUILD}`,
    "eas build --platform ios \\\n  --profile preview \\\n  --non-interactive 2>&1 | tail -5",
    `${UPDATE} && eas update:list --branch a --non-interactive`,
  ]) {
    const res = gate(command);
    assert.equal(res.status, 0, `${command}\n${res.stderr}`);
  }
});
