const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

function load(file) {
  const path = resolve(__dirname, "..", file);
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  });
  const exports = {};
  new Function("require", "exports", outputText)(() => ({}), exports);
  return exports;
}

test("query cache is scoped to the authenticated user and cleared on demand", () => {
  const cache = load("src/lib/query-cache.ts");
  cache.clearQueryCache();
  cache.writeQueryCache("user-a", "payments", [{ id: "p1" }]);
  cache.writeQueryCache("user-b", "payments", [{ id: "p2" }]);

  assert.deepEqual(cache.readQueryCache("user-a", "payments"), [{ id: "p1" }]);
  assert.deepEqual(cache.readQueryCache("user-b", "payments"), [{ id: "p2" }]);
  assert.equal(cache.readQueryCache("user-a", "home"), undefined);

  cache.invalidateQueryCache("user-a", "pay");
  assert.equal(cache.readQueryCache("user-a", "payments"), undefined);
  assert.deepEqual(cache.readQueryCache("user-b", "payments"), [{ id: "p2" }]);

  cache.clearQueryCache();
  assert.equal(cache.queryCacheSize(), 0);
  assert.equal(cache.readQueryCache("user-b", "payments"), undefined);
});

test("writes started before a cache clear are ignored", () => {
  const cache = load("src/lib/query-cache.ts");
  cache.clearQueryCache();
  const started = cache.queryCacheGeneration();
  cache.clearQueryCache();
  cache.writeQueryCache("user-a", "payments", [{ id: "stale" }], started);
  assert.equal(cache.readQueryCache("user-a", "payments"), undefined);
});

test("duplicate in-flight queries share one request", async () => {
  const cache = load("src/lib/query-cache.ts");
  cache.clearQueryCache();
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { success: true, data: { ok: true } };
  };

  const [first, second] = await Promise.all([
    cache.cachedGetWithAuth("user-a", "/api/mobile/payments", fetcher, true),
    cache.cachedGetWithAuth("user-a", "/api/mobile/payments", fetcher, true)
  ]);

  assert.equal(calls, 1);
  assert.deepEqual(first, second);
  assert.equal(cache.readQueryCache("user-a", "/api/mobile/payments").data.ok, true);
});

test("fresh cached successes are reused until a forced refresh", async () => {
  const cache = load("src/lib/query-cache.ts");
  cache.clearQueryCache();
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    return { success: true, data: { n: calls } };
  };

  const first = await cache.cachedGetWithAuth("user-a", "/api/mobile/lease", fetcher, false);
  const second = await cache.cachedGetWithAuth("user-a", "/api/mobile/lease", fetcher, false);
  const forced = await cache.cachedGetWithAuth("user-a", "/api/mobile/lease", fetcher, true);

  assert.equal(calls, 2);
  assert.equal(first.data.n, 1);
  assert.equal(second.data.n, 1);
  assert.equal(forced.data.n, 2);
});
