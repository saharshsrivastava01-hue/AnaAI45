import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { webcrypto } from "node:crypto";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const CREATOR_ID = "11111111-1111-4111-8111-111111111111";

function base64(bytes) {
  return Buffer.from(bytes).toString("base64");
}
function hex(bytes) {
  return [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, "0")).join("");
}
async function makeKey() {
  const pair = await crypto.subtle.generateKey({ name:"ECDSA", namedCurve:"P-256" }, true, ["sign", "verify"]);
  const publicBytes = new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey));
  return {
    privateKey: pair.privateKey,
    publicKey: base64(publicBytes),
    fingerprint: hex(await crypto.subtle.digest("SHA-256", publicBytes))
  };
}
async function sign(privateKey, payload) {
  const bytes = await crypto.subtle.sign(
    { name:"ECDSA", hash:"SHA-256" },
    privateKey,
    new TextEncoder().encode(JSON.stringify(payload))
  );
  return base64(bytes);
}

class FakeD1 {
  constructor() {
    this.rates = new Map();
    this.creators = new Map();
    this.keyEvents = new Map();
  }
  prepare(sql) { return new FakeStatement(this, sql); }
  async batch(statements) {
    const creators = new Map([...this.creators].map(([id, row]) => [id, { ...row }]));
    const keyEvents = new Map([...this.keyEvents].map(([id, row]) => [id, { ...row }]));
    try {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      return results;
    } catch (error) {
      this.creators = creators;
      this.keyEvents = keyEvents;
      throw error;
    }
  }
}
class FakeStatement {
  constructor(db, sql) { this.db = db; this.sql = sql; this.values = []; }
  bind(...values) { this.values = values; return this; }
  async first() {
    const v = this.values;
    if (this.sql.trimStart().startsWith("INSERT INTO rate_limits")) {
      const [bucket, now] = v;
      let row = this.db.rates.get(bucket);
      if (!row || now - row.window_started >= 60) row = { hits:1, window_started:now };
      else row.hits += 1;
      this.db.rates.set(bucket, row);
      return { hits:row.hits };
    }
    if (this.sql.includes("FROM creator_key_events") && this.sql.includes("old_fingerprint")) {
      const [oldFingerprint, newFingerprint] = v;
      const event = [...this.db.keyEvents.values()].find(row =>
        row.old_fingerprint === oldFingerprint || row.new_fingerprint === newFingerprint
      );
      return event ? { id:event.id } : null;
    }
    if (this.sql.includes("FROM creators WHERE id=?")) {
      const row = this.db.creators.get(v[0]);
      return row ? { ...row } : null;
    }
    return null;
  }
  async run() {
    const v = this.values;
    if (this.sql.includes("INSERT INTO creator_key_events")) {
      const [id, newFingerprint, newPublicKey, oldSignature, newSignature, createdAt, creatorId, oldFingerprint, oldPublicKey] = v;
      const creator = this.db.creators.get(creatorId);
      if (!creator || !["pending", "approved"].includes(creator.status) ||
          creator.owner_fingerprint !== oldFingerprint || creator.owner_public_key !== oldPublicKey) {
        return { meta:{ changes:0 } };
      }
      if (this.db.keyEvents.has(id)) throw new Error("UNIQUE constraint failed: creator_key_events.id");
      this.db.keyEvents.set(id, {
        id, creator_id:creatorId, old_fingerprint:oldFingerprint, new_fingerprint:newFingerprint,
        old_public_key:oldPublicKey, new_public_key:newPublicKey,
        old_signature:oldSignature, new_signature:newSignature, created_at:createdAt
      });
      return { meta:{ changes:1 } };
    }
    if (this.sql.includes("UPDATE creators") && this.sql.includes("owner_public_key=?")) {
      const [newPublicKey, newFingerprint, verifiedAt, creatorId, oldFingerprint, oldPublicKey] = v;
      const creator = this.db.creators.get(creatorId);
      if (!creator || !["pending", "approved"].includes(creator.status) ||
          creator.owner_fingerprint !== oldFingerprint || creator.owner_public_key !== oldPublicKey) {
        return { meta:{ changes:0 } };
      }
      if ([...this.db.creators.values()].some(row => row.id !== creatorId && row.owner_fingerprint === newFingerprint)) {
        throw new Error("UNIQUE constraint failed: creators.owner_fingerprint");
      }
      creator.owner_public_key = newPublicKey;
      creator.owner_fingerprint = newFingerprint;
      creator.ownership_verified_at = verifiedAt;
      return { meta:{ changes:1 } };
    }
    return { meta:{ changes:0 } };
  }
}

function envFor(db) { return { DB:db }; }
async function send(db, method, path, body, ip = "198.51.100.90") {
  const request = new Request("https://worker.test" + path, {
    method,
    headers: { "content-type":"application/json", "CF-Connecting-IP":ip },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return worker.fetch(request, envFor(db));
}
async function setupCreator(status = "approved") {
  const oldKey = await makeKey();
  const db = new FakeD1();
  db.creators.set(CREATOR_ID, {
    id:CREATOR_ID, handle:"secure_creator", status,
    owner_public_key:oldKey.publicKey, owner_fingerprint:oldKey.fingerprint,
    ownership_verified_at:new Date().toISOString()
  });
  return { db, oldKey };
}
async function rotationBody(creatorId, oldKey, newKey, overrides = {}) {
  const createdAt = overrides.createdAt || new Date().toISOString();
  const payload = {
    creatorId,
    oldFingerprint:oldKey.fingerprint,
    newFingerprint:newKey.fingerprint,
    newPublicKey:newKey.publicKey,
    createdAt,
    version:1
  };
  const oldSignature = overrides.oldSignature || await sign(oldKey.privateKey, payload);
  const newSignature = overrides.newSignature || await sign(newKey.privateKey, payload);
  return { newPublicKey:newKey.publicKey, newFingerprint:newKey.fingerprint, createdAt, oldSignature, newSignature };
}

test("key rotation requires both keys and atomically retires the old post-signing key", async () => {
  const { db, oldKey } = await setupCreator();
  const newKey = await makeKey();
  const body = await rotationBody(CREATOR_ID, oldKey, newKey);
  const response = await send(db, "POST", "/api/v1/creators/" + CREATOR_ID + "/rotate-key", body);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.fingerprint, newKey.fingerprint);
  assert.equal(db.creators.get(CREATOR_ID).owner_fingerprint, newKey.fingerprint);
  assert.equal(db.keyEvents.size, 1);
  const event = [...db.keyEvents.values()][0];
  assert.equal(event.old_fingerprint, oldKey.fingerprint);
  assert.equal(event.new_fingerprint, newKey.fingerprint);

  const post = {
    creatorId:CREATOR_ID, id:crypto.randomUUID(), title:"Old key post",
    body:"This must not be accepted.", category:"General",
    createdAt:new Date().toISOString(), version:1, fingerprint:oldKey.fingerprint
  };
  const oldPostSignature = await sign(oldKey.privateKey, post);
  const oldPost = await send(db, "POST", "/api/v1/posts", { ...post, signature:oldPostSignature }, "198.51.100.91");
  assert.equal(oldPost.status, 403);
});

test("rotation rejects an invalid current-key signature without changing the owner", async () => {
  const { db, oldKey } = await setupCreator();
  const newKey = await makeKey();
  const body = await rotationBody(CREATOR_ID, oldKey, newKey, { oldSignature:base64(new Uint8Array(64)) });
  const response = await send(db, "POST", "/api/v1/creators/" + CREATOR_ID + "/rotate-key", body);
  assert.equal(response.status, 403);
  assert.equal(db.creators.get(CREATOR_ID).owner_fingerprint, oldKey.fingerprint);
  assert.equal(db.keyEvents.size, 0);
});

test("rotation rejects an invalid replacement-key signature without changing the owner", async () => {
  const { db, oldKey } = await setupCreator();
  const newKey = await makeKey();
  const body = await rotationBody(CREATOR_ID, oldKey, newKey, { newSignature:base64(new Uint8Array(64)) });
  const response = await send(db, "POST", "/api/v1/creators/" + CREATOR_ID + "/rotate-key", body);
  assert.equal(response.status, 403);
  assert.equal(db.creators.get(CREATOR_ID).owner_fingerprint, oldKey.fingerprint);
  assert.equal(db.keyEvents.size, 0);
});

test("rotation rejects stale timestamps and malformed fingerprints before database mutation", async () => {
  const { db, oldKey } = await setupCreator();
  const newKey = await makeKey();
  const stale = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const body = await rotationBody(CREATOR_ID, oldKey, newKey, { createdAt:stale });
  const response = await send(db, "POST", "/api/v1/creators/" + CREATOR_ID + "/rotate-key", body);
  assert.equal(response.status, 400);
  const malformed = await send(db, "POST", "/api/v1/creators/" + CREATOR_ID + "/rotate-key", { ...body, newFingerprint:"bad" }, "198.51.100.92");
  assert.equal(malformed.status, 400);
  assert.equal(db.creators.get(CREATOR_ID).owner_fingerprint, oldKey.fingerprint);
  assert.equal(db.keyEvents.size, 0);
});

test("rejected creator accounts cannot rotate keys", async () => {
  const { db, oldKey } = await setupCreator("rejected");
  const newKey = await makeKey();
  const body = await rotationBody(CREATOR_ID, oldKey, newKey);
  const response = await send(db, "POST", "/api/v1/creators/" + CREATOR_ID + "/rotate-key", body);
  assert.equal(response.status, 404);
  assert.equal(db.creators.get(CREATOR_ID).owner_fingerprint, oldKey.fingerprint);
  assert.equal(db.keyEvents.size, 0);
});

test("rotation rejects a key already bound to another creator and rolls back its audit event", async () => {
  const { db, oldKey } = await setupCreator();
  const otherKey = await makeKey();
  db.creators.set("22222222-2222-4222-8222-222222222222", {
    id:"22222222-2222-4222-8222-222222222222", handle:"other_creator", status:"approved",
    owner_public_key:otherKey.publicKey, owner_fingerprint:otherKey.fingerprint,
    ownership_verified_at:new Date().toISOString()
  });
  const body = await rotationBody(CREATOR_ID, oldKey, otherKey);
  const response = await send(db, "POST", "/api/v1/creators/" + CREATOR_ID + "/rotate-key", body);
  assert.equal(response.status, 409);
  assert.equal(db.creators.get(CREATOR_ID).owner_fingerprint, oldKey.fingerprint);
  assert.equal(db.keyEvents.size, 0);
});

test("a stale old-key rotation replay cannot append a second event", async () => {
  const { db, oldKey } = await setupCreator();
  const newKey = await makeKey();
  const body = await rotationBody(CREATOR_ID, oldKey, newKey);
  const first = await send(db, "POST", "/api/v1/creators/" + CREATOR_ID + "/rotate-key", body);
  assert.equal(first.status, 200);
  const replay = await send(db, "POST", "/api/v1/creators/" + CREATOR_ID + "/rotate-key", body, "198.51.100.93");
  assert.equal(replay.status, 400);
  assert.equal(db.keyEvents.size, 1);
  assert.equal(db.creators.get(CREATOR_ID).owner_fingerprint, newKey.fingerprint);
});

test("a retired creator key cannot be reactivated in a later rotation", async () => {
  const { db, oldKey } = await setupCreator();
  const middleKey = await makeKey();
  const firstBody = await rotationBody(CREATOR_ID, oldKey, middleKey);
  const first = await send(db, "POST", "/api/v1/creators/" + CREATOR_ID + "/rotate-key", firstBody);
  assert.equal(first.status, 200);

  const finalKey = await makeKey();
  const secondBody = await rotationBody(CREATOR_ID, middleKey, oldKey);
  const reactivation = await send(db, "POST", "/api/v1/creators/" + CREATOR_ID + "/rotate-key", secondBody, "198.51.100.94");
  assert.equal(reactivation.status, 409);
  assert.equal(db.creators.get(CREATOR_ID).owner_fingerprint, middleKey.fingerprint);
  assert.equal(db.keyEvents.size, 1);
  assert.notEqual(finalKey.fingerprint, oldKey.fingerprint);
});
