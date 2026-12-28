// decide.test.ts: the shape call must hear everyday word forms, not only the singular.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decideShape } from "./decide.js";

test("decideShape hears notifications, sensors, widgets and live activities", () => {
  const agent = decideShape("an agent app that sends notifications and reads sensors");
  assert.equal(agent.shape, "native");
  assert.deepEqual(agent.signals, ["sensors", "proactive push"]);

  for (const brief of ["an app with widgets", "an app with live activities", "an app with a live activity", "an app that runs background tasks"]) {
    assert.equal(decideShape(brief).shape, "native", brief);
  }
  assert.equal(decideShape("a reactive cloud-backed recipe list").shape, "pwa");
});

test("decideShape hears a need that a line break or a double space cuts in two", () => {
  for (const brief of [
    "a run tracker with background\nlocation",
    "match scores with live  activities",
    "a journal with durable local\nmemory",
    "a durable-memory agent",
    "an album with large amounts of photo and\nvideo data",
  ]) {
    assert.equal(decideShape(brief).shape, "native", brief);
  }
  // "large" in one point and "data" in another are not one need.
  assert.equal(decideShape("a news page for large companies\n- links\n- employee data export").shape, "pwa");
});
