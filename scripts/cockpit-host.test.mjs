// scripts/cockpit-host.test.mjs: the cockpit answers only on localhost, and not to requests from other sites.
// No network beyond loopback.

import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { server } from "../src/cockpit/server.mjs";

test("the cockpit refuses another site's name and another site's requests", async () => {
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    const { port } = server.address();
    const status = (headers) =>
      new Promise((resolve, reject) => {
        request({ host: "127.0.0.1", port, path: "/api/status", headers }, (res) => {
          res.resume();
          resolve(res.statusCode);
        }).on("error", reject).end();
      });
    assert.equal(await status({ Host: `localhost:${port}` }), 200);
    assert.equal(await status({ Host: `127.0.0.1:${port}` }), 200);
    assert.equal(await status({ Host: `evil.example:${port}` }), 403);
    assert.equal(await status({ Host: `localhost:${port}`, "Sec-Fetch-Site": "cross-site" }), 403);
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
});
