// decide-ruled-out.test.ts: a capability the brief rules out is not a reason to go native.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decideShape } from "./decide.js";

test("decideShape does not count a signal the brief rules out", () => {
  const d = decideShape("a reactive, cloud-backed agent with no proactive push, no background work and no sensors");
  assert.deepEqual(d.signals, []);
  assert.equal(d.shape, "pwa");
  assert.equal(decideShape("a recipe list that doesn't need push notifications").shape, "pwa");
});

test("decideShape still counts a signal the brief needs", () => {
  for (const brief of [
    "an agent that is useless without push notifications",
    "no signup, push notifications every morning",
    "no push today, but push is needed at launch",
  ]) {
    assert.deepEqual(decideShape(brief).signals, ["proactive push"], brief);
    assert.equal(decideShape(brief).shape, "native", brief);
  }
});
