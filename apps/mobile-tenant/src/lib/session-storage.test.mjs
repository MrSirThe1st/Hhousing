import test from "node:test";
import assert from "node:assert/strict";
import { createSessionStorage } from "./session-storage.ts";

function store() {
  const entries = new Map();
  return {
    entries,
    getItem: async (key) => entries.get(key) ?? null,
    setItem: async (key, value) => { entries.set(key, value); },
    removeItem: async (key) => { entries.delete(key); }
  };
}

test("discards legacy plaintext and persists only an installation marker outside secure storage", async () => {
  const secure = store();
  const legacy = store();
  legacy.entries.set("auth", "legacy");
  const session = createSessionStorage(secure, legacy);
  assert.equal(await session.getItem("auth"), null);
  const value = "🔒".repeat(2000);
  await session.setItem("auth", value);
  assert.deepEqual([...legacy.entries], [["auth.installed", "1"]]);
  assert.ok([...secure.entries.values()].every((part) => Buffer.byteLength(part) < 2048));
  assert.equal(await createSessionStorage(secure, legacy).getItem("auth"), value);
  assert.equal(await createSessionStorage(secure, store()).getItem("auth"), null);
  assert.equal(secure.entries.size, 0);
});

test("an interrupted refresh leaves a complete prior session and no plaintext fallback", async () => {
  const secure = store();
  const session = createSessionStorage(secure, store());
  await session.setItem("auth", "tenant-1");
  secure.setItem = async (key, value) => {
    if (key.endsWith(".1")) throw new Error("write failed");
    secure.entries.set(key, value);
  };
  await assert.rejects(session.setItem("auth", "x".repeat(1000)), /write failed/);
  assert.equal(await session.getItem("auth"), "tenant-1");
  assert.equal(secure.entries.size, 2);
});

test("logout clears pending writes before another account can restore a session", async () => {
  const secure = store();
  const legacy = store();
  const session = createSessionStorage(secure, legacy);
  await Promise.all([session.setItem("auth", "tenant-1"), session.removeItem("auth")]);
  assert.equal(await session.getItem("auth"), null);
  assert.equal(secure.entries.size, 0);
  await session.setItem("auth", "tenant-2");
  assert.equal(await session.getItem("auth"), "tenant-2");
  secure.entries.delete("auth.a.0");
  assert.equal(await session.getItem("auth"), null);
});
