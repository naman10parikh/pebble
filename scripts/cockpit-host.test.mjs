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
    const status = (headers, method = "GET", path = "/api/status") =>
      new Promise((resolve, reject) => {
        request({ host: "127.0.0.1", port, method, path, headers }, (res) => {
          res.resume();
          resolve(res.statusCode);
        }).on("error", reject).end();
      });
    assert.equal(await status({ Host: `localhost:${port}` }), 200);
    assert.equal(await status({ Host: `127.0.0.1:${port}` }), 200);
    assert.equal(await status({ Host: `evil.example:${port}` }), 403);
    assert.equal(await status({ Host: `evil.example:${port}` }, "GET", "/"), 403);

    const Host = `localhost:${port}`;
    const foreign = [
      { "Sec-Fetch-Site": "cross-site" },
      { "Sec-Fetch-Site": "same-site" }, // a page on another port of this Mac
      { Origin: "https://evil.example" },
      { Origin: "http://localhost:3000" },
      { Origin: "null" },
    ];
    for (const headers of foreign) {
      assert.equal(await status({ Host, ...headers }), 403, JSON.stringify(headers));
      assert.equal(await status({ Host, ...headers }, "POST", "/"), 403, JSON.stringify(headers));
      assert.equal(await status({ Host, ...headers }, "GET", "/"), 200, "a link to the page still opens it");
    }
    const own = { Host, Origin: `http://${Host}`, "Sec-Fetch-Site": "same-origin" };
    for (const headers of [own, { Host, "Sec-Fetch-Site": "none" }, { Host: `[::1]:${port}` }]) {
      assert.equal(await status(headers), 200, JSON.stringify(headers));
    }
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
});
