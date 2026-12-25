// scripts/cockpit-dash-query.test.mjs: a cockpit query that starts with a dash is text, not a CLI option.
// Needs dist/cli.js (npm run build), like the cockpit itself. No network beyond loopback.

import { test } from "node:test";
import assert from "node:assert/strict";
import { server } from "../src/cockpit/server.mjs";

test("the cockpit answers queries that start with a dash", async () => {
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const get = async (path) => (await fetch(base + path)).json();

    const search = await get(`/api/brain/search?q=${encodeURIComponent("--environment")}`);
    assert.equal(search.ok, true);
    assert.match(search.output, /^\[1\] \S+\.md/m);

    const ask = await get(`/api/ask?q=${encodeURIComponent("--environment")}`);
    assert.equal(ask.ok, true);
    assert.ok(ask.citations.length > 0);

    const decide = await get(`/api/ask?mode=decide&q=${encodeURIComponent("-ble app")}`);
    assert.equal(decide.ok, true);
    assert.match(decide.answer, /shape: native/);
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
});
