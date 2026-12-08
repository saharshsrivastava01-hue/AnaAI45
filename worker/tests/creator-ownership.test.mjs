import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { webcrypto } from "node:crypto";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const TEST_ADMIN_TOKEN = "a".repeat(64);

class FakeD1 {
  constructor() {
    this.rates = new Map();
    this.creators = new Map();
    this.posts = new Map();
    this.reports = new Map();
    this.moderationEvents = new Map();
  }
  prepare(sql) { return new FakeStatement(this, sql); }
  async batch(statements) {
    const results = [];
    for (const statement of statements) results.push(await statement.run());
    return results;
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
    if (this.sql.startsWith("SELECT hits, window_started FROM rate_limits")) return this.db.rates.get(v[0]) || null;
    if (this.sql.startsWith("SELECT id,COALESCE(rejected_handle,handle) AS handle,status FROM creators WHERE owner_fingerprint")) {
      const row = [...this.db.creators.values()].find(x => x.owner_fingerprint === v[0]);
      return row ? { id:row.id, handle:row.rejected_handle || row.handle, status:row.status } : null;
    }
    if (this.sql.startsWith("SELECT id,handle,status,owner_public_key,owner_fingerprint,ownership_verified_at FROM creators WHERE id")) {
      const row = this.db.creators.get(v[0]);
      return row ? { ...row } : null;
    }
    return null;
  }
  async all() {
    if (this.sql.includes("FROM creators WHERE status='pending'")) {
      return { results:[...this.db.creators.values()].filter(x => x.status === "pending").map(x => ({...x})) };
    }
    if (this.sql.includes("FROM posts p JOIN creators c") && this.sql.includes("p.status='pending'")) {
      return { results:[...this.db.posts.values()].filter(x => x.status === "pending").map(x => ({...x})) };
    }
    if (this.sql.includes("FROM abuse_reports WHERE status='pending'")) {
      return { results:[...this.db.reports.values()].filter(x => x.status === "pending").map(x => ({...x})) };
    }
    if (this.sql.includes("FROM moderation_events ORDER BY")) {
      return { results:[...this.db.moderationEvents.values()].sort((a,b) => b.created_at.localeCompare(a.created_at)).map(x => ({...x})) };
    }
    return { results:[] };
  }
  async run() {
    const v = this.values;
    if (this.sql.trimStart().startsWith("INSERT INTO moderation_events")) {
      let eventId, targetType, action, toStatus, note, createdAt, targetId, row, requiresOwner = false, requiresCurrentPostKey = false;
      if (this.sql.includes("FROM abuse_reports")) {
        [eventId, action, toStatus, note, createdAt, targetId] = v;
        targetType = "report";
        row = this.db.reports.get(targetId);
      } else {
        [eventId, targetType, action, toStatus, note, createdAt, targetId] = v;
        const map = targetType === "creator" ? this.db.creators : this.db.posts;
        row = map.get(targetId);
        requiresOwner = targetType === "creator" && this.sql.includes("owner_public_key IS NOT NULL");
        requiresCurrentPostKey = targetType === "post" && this.sql.includes("author_fingerprint");
      }
      const postCreator = requiresCurrentPostKey ? this.db.creators.get(row?.creator_id) : null;
      if (!row || row.status !== "pending" ||
          (requiresOwner && (!row.owner_public_key || !row.owner_fingerprint || !row.ownership_verified_at)) ||
          (requiresCurrentPostKey && (!postCreator || postCreator.status !== "approved" ||
            !postCreator.owner_public_key || !postCreator.ownership_verified_at ||
            postCreator.owner_fingerprint !== row.author_fingerprint))) {
        return { meta:{ changes:0 } };
      }
      this.db.moderationEvents.set(eventId, {
        id:eventId,target_type:targetType,target_id:targetId,action,from_status:"pending",
        to_status:toStatus,actor_type:"shared-admin-token",moderator_note:note,created_at:createdAt
      });
      return { meta:{ changes:1 } };
    }
    if (this.sql.startsWith("INSERT INTO rate_limits")) {
      this.db.rates.set(v[0], { hits:1, window_started:v[1] });
      return { meta:{ changes:1 } };
    }
    if (this.sql.startsWith("UPDATE rate_limits SET hits=hits+1")) {
      const row = this.db.rates.get(v[0]);
      if (row) row.hits += 1;
      return { meta:{ changes:row ? 1 : 0 } };
    }
    if (this.sql.startsWith("INSERT INTO creators")) {
      const [id,handle,display_name,bio,website,created_at,owner_public_key,owner_fingerprint,ownership_verified_at] = v;
      if ([...this.db.creators.values()].some(x => x.handle.toLowerCase() === handle.toLowerCase() || x.owner_fingerprint === owner_fingerprint)) {
        throw Error("UNIQUE constraint failed");
      }
      this.db.creators.set(id, { id,handle,display_name,bio,website,created_at,status:"pending",rejected_handle:null,owner_public_key,owner_fingerprint,ownership_verified_at });
      return { meta:{ changes:1 } };
    }
    if (this.sql.startsWith("UPDATE creators SET status=?")) {
      const [status,id] = v;
      const row = this.db.creators.get(id);
      const requiresOwner = this.sql.includes("owner_public_key IS NOT NULL");
      if (!row || row.status !== "pending" || (requiresOwner && (!row.owner_public_key || !row.owner_fingerprint || !row.ownership_verified_at))) return { meta:{ changes:0 } };
      if (this.sql.includes("rejected_handle=handle")) {
        row.rejected_handle = row.handle;
        row.handle = "rejected-" + row.id;
      }
      row.status = status;
      return { meta:{ changes:1 } };
    }
    if (this.sql.startsWith("INSERT INTO posts")) {
      const [id,creator_id,title,body,category,created_at,author_fingerprint,author_signature] = v;
      if (this.db.posts.has(id)) throw Error("UNIQUE constraint failed");
      this.db.posts.set(id, { id,creator_id,title,body,category,created_at,status:"pending",author_fingerprint,author_signature });
      return { meta:{ changes:1 } };
    }
    if (this.sql.startsWith("INSERT INTO abuse_reports")) {
      const [id,label,reason,details,created_at] = v;
      this.db.reports.set(id, { id,label,reason,details,created_at,status:"pending" });
      return { meta:{ changes:1 } };
    }
    if (this.sql.startsWith("UPDATE posts SET status=?")) {
      const [status,id] = v;
      const row = this.db.posts.get(id);
      if (!row || row.status !== "pending") return { meta:{ changes:0 } };
      if (this.sql.includes("author_fingerprint")) {
        const creator = this.db.creators.get(row.creator_id);
        if (!creator || creator.status !== "approved" || !creator.owner_public_key ||
            !creator.ownership_verified_at || creator.owner_fingerprint !== row.author_fingerprint) {
          return { meta:{ changes:0 } };
        }
      }
      row.status = status;
      return { meta:{ changes:1 } };
    }
    if (this.sql.startsWith("UPDATE abuse_reports SET status=?")) {
      const [status,id] = v;
      const row = this.db.reports.get(id);
      if (!row || row.status !== "pending") return { meta:{ changes:0 } };
      row.status = status;
      return { meta:{ changes:1 } };
    }
    throw Error("FakeD1 does not implement SQL: " + this.sql);
  }
}

const db = new FakeD1();
const env = { DB:db, ALLOWED_ORIGIN:"https://ultra.test", ADMIN_TOKEN:TEST_ADMIN_TOKEN };
async function request(method, path, body, token, ip = "203.0.113.10") {
  const headers = { Origin:"https://ultra.test", "CF-Connecting-IP":ip };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = "Bearer " + token;
  return worker.fetch(new Request("https://worker.test" + path, {
    method, headers, body:body === undefined ? undefined : JSON.stringify(body)
  }), env);
}
async function rawRequest(method, path, rawBody, token, ip = "203.0.113.10") {
  const headers = { Origin:"https://ultra.test", "CF-Connecting-IP":ip, "content-type":"application/json" };
  if (token) headers.authorization = "Bearer " + token;
  return worker.fetch(new Request("https://worker.test" + path, { method, headers, body:rawBody }), env);
}
async function makeKeyPair() {
  const pair = await crypto.subtle.generateKey({ name:"ECDSA", namedCurve:"P-256" }, false, ["sign","verify"]);
  const publicBytes = new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey));
  const publicKey = Buffer.from(publicBytes).toString("base64");
  const fingerprint = Buffer.from(await crypto.subtle.digest("SHA-256", publicBytes)).toString("hex");
  return { pair, publicKey, fingerprint };
}
async function sign(privateKey, payload) {
  const bytes = await crypto.subtle.sign({ name:"ECDSA", hash:"SHA-256" }, privateKey, new TextEncoder().encode(JSON.stringify(payload)));
  return Buffer.from(bytes).toString("base64");
}
async function enroll(handle = "securecreator", website = "", ip = "203.0.113.10") {
  const key = await makeKeyPair();
  const claim = {
    handle, displayName:"Secure Creator", bio:"Test profile", website,
    createdAt:new Date().toISOString(), version:1,
    publicKey:key.publicKey, fingerprint:key.fingerprint
  };
  const signature = await sign(key.pair.privateKey, claim);
  const response = await request("POST", "/api/v1/creators", { ...claim, signature }, undefined, ip);
  const data = await response.json();
  return { ...key, claim, signature, response, data };
}

test("creator enrollment rejects unsafe or credential-bearing website URLs", async () => {
  const before = db.creators.size;
  const invalid = [
    ["badhttpurl", "http://example.com"],
    ["badscripturl", "javascript:alert(1)"],
    ["badcredentialurl", "https://user:password@example.com/profile"],
    ["badcontrolurl", "https://example.com\n.evil"],
    ["badlongurl", "https://" + "a".repeat(2050) + ".com"]
  ];
  for (const [index, [handle, website]] of invalid.entries()) {
    const result = await enroll(handle, website, "203.0.113." + (100 + index));
    assert.equal(result.response.status, 400, handle);
  }
  assert.equal(db.creators.size, before);
});

test("creator enrollment requires a fresh signature matching its public key", async () => {
  const wrongKey = await makeKeyPair();
  const claim = {
    handle:"forgedcreator", displayName:"Forged", bio:"", website:"",
    createdAt:new Date().toISOString(), version:1,
    publicKey:wrongKey.publicKey, fingerprint:wrongKey.fingerprint
  };
  const attacker = await makeKeyPair();
  const response = await request("POST", "/api/v1/creators", { ...claim, signature:await sign(attacker.pair.privateKey, claim) });
  assert.equal(response.status, 400);
  assert.equal(db.creators.size, 0);
});

test("a verified creator can be approved and resolve its local key after refresh", async () => {
  const result = await enroll("securecreator", "https://example.com/creator");
  assert.equal(result.response.status, 201);
  assert.equal(result.data.ownershipVerified, true);
  const owner = await request("GET", "/api/v1/creators/by-key/" + result.fingerprint);
  const ownerData = await owner.json();
  assert.equal(owner.status, 200);
  assert.equal(ownerData.id, result.data.id);
  const approval = await request("POST", "/api/v1/moderation/creators/" + result.data.id, { status:"approved" }, TEST_ADMIN_TOKEN);
  assert.equal(approval.status, 200);
  assert.equal(db.creators.get(result.data.id).status, "approved");
  const event = [...db.moderationEvents.values()].find(x => x.target_id === result.data.id);
  assert.equal(event?.target_type, "creator");
  assert.equal(event?.to_status, "approved");
});

test("post publishing requires a signature from the creator's enrolled key", async () => {
  const result = await enroll("postowner");
  const approval = await request("POST", "/api/v1/moderation/creators/" + result.data.id, { status:"approved" }, TEST_ADMIN_TOKEN);
  assert.equal(approval.status, 200);
  const post = {
    creatorId:result.data.id, id:crypto.randomUUID(), title:"Signed post", body:"Only the owner key can submit this.",
    category:"Technology", createdAt:new Date().toISOString(), version:1, fingerprint:result.fingerprint
  };
  const forged = await makeKeyPair();
  const bad = await request("POST", "/api/v1/posts", { ...post, signature:await sign(forged.pair.privateKey, post) });
  assert.equal(bad.status, 403);
  assert.equal(db.posts.size, 0);
  const signature = await sign(result.pair.privateKey, post);
  const good = await request("POST", "/api/v1/posts", { ...post, signature });
  const data = await good.json();
  assert.equal(good.status, 201);
  assert.equal(data.status, "pending");
  assert.equal(db.posts.get(post.id).author_fingerprint, result.fingerprint);
  const replay = await request("POST", "/api/v1/posts", { ...post, signature });
  assert.equal(replay.status, 409);
  const postApproval = await request("POST", "/api/v1/moderation/posts/" + post.id, { status:"approved" }, TEST_ADMIN_TOKEN);
  assert.equal(postApproval.status, 200);
  const event = [...db.moderationEvents.values()].find(x => x.target_id === post.id);
  assert.equal(event?.target_type, "post");
  assert.equal(event?.to_status, "approved");
});


test("rejecting a creator releases the handle while preserving the rejected key record", async () => {
  const rejected = await enroll("releasedhandle", "", "198.51.100.70");
  assert.equal(rejected.response.status, 201);
  const missingReason = await request("POST", "/api/v1/moderation/creators/" + rejected.data.id, { status:"rejected", note:"" }, TEST_ADMIN_TOKEN, "198.51.100.71");
  assert.equal(missingReason.status, 400);
  assert.equal(db.creators.get(rejected.data.id).status, "pending");
  const decision = await request("POST", "/api/v1/moderation/creators/" + rejected.data.id, { status:"rejected", note:"Handle claim conflicts with an existing verified identity." }, TEST_ADMIN_TOKEN, "198.51.100.74");
  assert.equal(decision.status, 200);
  const stored = db.creators.get(rejected.data.id);
  assert.equal(stored.status, "rejected");
  assert.equal(stored.rejected_handle, "releasedhandle");
  assert.equal(stored.handle, "rejected-" + rejected.data.id);
  const rejectionEvent = [...db.moderationEvents.values()].find(row => row.target_id === rejected.data.id);
  assert.equal(rejectionEvent?.moderator_note, "Handle claim conflicts with an existing verified identity.");
  const lookup = await request("GET", "/api/v1/creators/by-key/" + rejected.fingerprint, undefined, undefined, "198.51.100.72");
  const lookupData = await lookup.json();
  assert.equal(lookup.status, 200);
  assert.equal(lookupData.handle, "releasedhandle");
  assert.equal(lookupData.status, "rejected");
  const newOwner = await enroll("releasedhandle", "", "198.51.100.73");
  assert.equal(newOwner.response.status, 201);
  assert.notEqual(newOwner.fingerprint, rejected.fingerprint);
  assert.equal(db.creators.get(newOwner.data.id).handle, "releasedhandle");
});

test("post rejection requires and records a moderation reason", async () => {
  const creator = await enroll("postrejectowner", "", "198.51.100.80");
  assert.equal(creator.response.status, 201);
  const approval = await request("POST", "/api/v1/moderation/creators/" + creator.data.id, { status:"approved" }, TEST_ADMIN_TOKEN, "198.51.100.81");
  assert.equal(approval.status, 200);
  const post = {
    creatorId:creator.data.id, id:crypto.randomUUID(), title:"Rejected post",
    body:"Needs a reason when rejected.", category:"General",
    createdAt:new Date().toISOString(), version:1, fingerprint:creator.fingerprint
  };
  const signature = await sign(creator.pair.privateKey, post);
  const submitted = await request("POST", "/api/v1/posts", { ...post, signature }, undefined, "198.51.100.82");
  assert.equal(submitted.status, 201);
  const missing = await request("POST", "/api/v1/moderation/posts/" + post.id, { status:"rejected" }, TEST_ADMIN_TOKEN, "198.51.100.83");
  assert.equal(missing.status, 400);
  assert.equal(db.posts.get(post.id).status, "pending");
  const decision = await request("POST", "/api/v1/moderation/posts/" + post.id, {
    status:"rejected", note:"The submission contains an unsupported impersonation claim."
  }, TEST_ADMIN_TOKEN, "198.51.100.84");
  assert.equal(decision.status, 200);
  const event = [...db.moderationEvents.values()].find(row => row.target_id === post.id);
  assert.equal(event?.moderator_note, "The submission contains an unsupported impersonation claim.");
});

test("legacy creators without an enrolled owner key cannot publish or be approved", async () => {
  const id = crypto.randomUUID();
  db.creators.set(id, {
    id, handle:"legacycreator", display_name:"Legacy", status:"pending",
    owner_public_key:null, owner_fingerprint:null, ownership_verified_at:null
  });
  const approval = await request("POST", "/api/v1/moderation/creators/" + id, { status:"approved" }, TEST_ADMIN_TOKEN);
  assert.equal(approval.status, 409);
  assert.equal(db.creators.get(id).status, "pending");
});

test("abuse report submission rejects non-text and oversized fields without truncation", async () => {
  const before = db.reports.size;
  const invalid = [
    { label:{ value:"spam" }, reason:"Spam" },
    { label:"spam", reason:["Spam"] },
    { label:"spam", reason:"Spam", details:{ evidence:"link" } },
    { label:"x".repeat(81), reason:"Spam" },
    { label:"spam", reason:"x".repeat(61) },
    { label:"spam", reason:"Spam", details:"x".repeat(1001) }
  ];
  for (const [index, payload] of invalid.entries()) {
    // Keep each malformed-input case in its own IP bucket so this test
    // verifies field validation rather than exhausting the report rate limit.
    const ip = "198.51.100." + (120 + index);
    const response = await request("POST", "/api/v1/reports", payload, undefined, ip);
    assert.equal(response.status, 400);
  }
  assert.equal(db.reports.size, before);
  const valid = await request("POST", "/api/v1/reports", {
    label:"  valid-report  ", reason:"  Spam  ", details:"  Supporting details  "
  }, undefined, "198.51.100.111");
  assert.equal(valid.status, 201);
  const stored = [...db.reports.values()].find(row => row.label === "valid-report");
  assert.equal(stored.reason, "Spam");
  assert.equal(stored.details, "Supporting details");
});

test("abuse reports can only be resolved by an operator and only once", async () => {
  const eventsBefore = db.moderationEvents.size;
  const created = await request("POST", "/api/v1/reports", { label:"spam-account", reason:"Spam", details:"Repeated spam" });
  assert.equal(created.status, 201);
  const report = [...db.reports.values()][0];
  const unauthorized = await request("POST", "/api/v1/moderation/reports/" + report.id, { status:"dismissed" });
  assert.equal(unauthorized.status, 401);
  assert.equal(db.reports.get(report.id).status, "pending");
  assert.equal(db.moderationEvents.size, eventsBefore);
  const reviewed = await request("POST", "/api/v1/moderation/reports/" + report.id, { status:"reviewed" }, TEST_ADMIN_TOKEN);
  assert.equal(reviewed.status, 200);
  assert.equal(db.reports.get(report.id).status, "reviewed");
  assert.equal(db.moderationEvents.size, eventsBefore + 1);
  const event = [...db.moderationEvents.values()].find(x => x.target_id === report.id);
  assert.equal(event.target_type, "report");
  assert.equal(event.action, "reviewed");
  assert.equal(event.actor_type, "shared-admin-token");
  const repeated = await request("POST", "/api/v1/moderation/reports/" + report.id, { status:"dismissed", note:"Duplicate resolution attempt" }, TEST_ADMIN_TOKEN);
  assert.equal(repeated.status, 404);
  assert.equal(db.moderationEvents.size, eventsBefore + 1);
  const queue = await request("GET", "/api/v1/moderation/queue", undefined, TEST_ADMIN_TOKEN);
  const queueData = await queue.json();
  assert.equal(queue.status, 200);
  assert.equal(queueData.events.length, db.moderationEvents.size);
});


test("abuse reports support dismissal and reject invalid transitions", async () => {
  const eventsBefore = db.moderationEvents.size;
  const created = await request(
    "POST",
    "/api/v1/reports",
    { label:"dismissal-test", reason:"Spam", details:"Repeated unsolicited posts" },
    undefined,
    "198.51.100.61"
  );
  assert.equal(created.status, 201);
  const report = [...db.reports.values()].find(row => row.label === "dismissal-test");
  assert.ok(report);

  const invalid = await request(
    "POST",
    "/api/v1/moderation/reports/" + report.id,
    { status:"approved" },
    TEST_ADMIN_TOKEN,
    "198.51.100.62"
  );
  assert.equal(invalid.status, 400);
  assert.equal(report.status, "pending");
  assert.equal(db.moderationEvents.size, eventsBefore);

  const missingNote = await request(
    "POST",
    "/api/v1/moderation/reports/" + report.id,
    { status:"dismissed", note:"   " },
    TEST_ADMIN_TOKEN,
    "198.51.100.63"
  );
  assert.equal(missingNote.status, 400);
  assert.equal(report.status, "pending");
  assert.equal(db.moderationEvents.size, eventsBefore);

  const dismissed = await request(
    "POST",
    "/api/v1/moderation/reports/" + report.id,
    { status:"dismissed", note:"Reviewed the evidence; it does not show a policy breach." },
    TEST_ADMIN_TOKEN,
    "198.51.100.65"
  );
  assert.equal(dismissed.status, 200);
  assert.equal(report.status, "dismissed");
  assert.equal(db.moderationEvents.size, eventsBefore + 1);
  const event = [...db.moderationEvents.values()].find(row => row.target_id === report.id);
  assert.equal(event?.target_type, "report");
  assert.equal(event?.action, "dismissed");
  assert.equal(event?.from_status, "pending");
  assert.equal(event?.to_status, "dismissed");
  assert.equal(event?.moderator_note, "Reviewed the evidence; it does not show a policy breach.");

  const repeated = await request(
    "POST",
    "/api/v1/moderation/reports/" + report.id,
    { status:"reviewed" },
    TEST_ADMIN_TOKEN,
    "198.51.100.64"
  );
  assert.equal(repeated.status, 404);
  assert.equal(report.status, "dismissed");
  assert.equal(db.moderationEvents.size, eventsBefore + 1);
});

test("creator and post moderation decisions are terminal and cannot be reversed", async () => {
  const creator = await enroll("terminalmoderation", "", "198.51.100.91");
  assert.equal(creator.response.status, 201);
  const creatorApproval = await request(
    "POST",
    "/api/v1/moderation/creators/" + creator.data.id,
    { status:"approved" },
    TEST_ADMIN_TOKEN,
    "198.51.100.92"
  );
  assert.equal(creatorApproval.status, 200);
  const creatorEvents = db.moderationEvents.size;
  const creatorReversal = await request(
    "POST",
    "/api/v1/moderation/creators/" + creator.data.id,
    { status:"rejected", note:"Attempted reversal" },
    TEST_ADMIN_TOKEN,
    "198.51.100.93"
  );
  assert.equal(creatorReversal.status, 409);
  assert.equal(db.creators.get(creator.data.id).status, "approved");
  assert.equal(db.moderationEvents.size, creatorEvents);

  const post = {
    creatorId:creator.data.id,
    id:crypto.randomUUID(),
    title:"Terminal moderation",
    body:"A final decision must not be silently reversed.",
    category:"General",
    createdAt:new Date().toISOString(),
    version:1,
    fingerprint:creator.fingerprint
  };
  const signature = await sign(creator.pair.privateKey, post);
  const submitted = await request(
    "POST",
    "/api/v1/posts",
    { ...post, signature },
    undefined,
    "198.51.100.94"
  );
  assert.equal(submitted.status, 201);
  const postApproval = await request(
    "POST",
    "/api/v1/moderation/posts/" + post.id,
    { status:"approved" },
    TEST_ADMIN_TOKEN,
    "198.51.100.95"
  );
  assert.equal(postApproval.status, 200);
  const postEvents = db.moderationEvents.size;
  const postReversal = await request(
    "POST",
    "/api/v1/moderation/posts/" + post.id,
    { status:"rejected", note:"Attempted reversal" },
    TEST_ADMIN_TOKEN,
    "198.51.100.96"
  );
  assert.equal(postReversal.status, 409);
  assert.equal(db.posts.get(post.id).status, "approved");
  assert.equal(db.moderationEvents.size, postEvents);
});

test("pending posts signed by a retired creator key cannot be approved after key rotation", async () => {
  const creator = await enroll("retiredpostkey", "", "198.51.100.101");
  assert.equal(creator.response.status, 201);
  const approvedCreator = await request(
    "POST", "/api/v1/moderation/creators/" + creator.data.id,
    { status:"approved" }, TEST_ADMIN_TOKEN, "198.51.100.102"
  );
  assert.equal(approvedCreator.status, 200);

  const post = {
    creatorId:creator.data.id, id:crypto.randomUUID(), title:"Queued before rotation",
    body:"This pending post was signed by the previous key.", category:"General",
    createdAt:new Date().toISOString(), version:1, fingerprint:creator.fingerprint
  };
  const signature = await sign(creator.pair.privateKey, post);
  const submitted = await request(
    "POST", "/api/v1/posts", { ...post, signature }, undefined, "198.51.100.103"
  );
  assert.equal(submitted.status, 201);
  assert.equal(db.posts.get(post.id).status, "pending");

  // Model a successful, already-verified dual-signature key rotation. The
  // queued post retains its original author fingerprint for audit purposes.
  const replacement = await makeKeyPair();
  const currentCreator = db.creators.get(creator.data.id);
  currentCreator.owner_public_key = replacement.publicKey;
  currentCreator.owner_fingerprint = replacement.fingerprint;
  currentCreator.ownership_verified_at = new Date().toISOString();

  const eventsBefore = db.moderationEvents.size;
  const approval = await request(
    "POST", "/api/v1/moderation/posts/" + post.id,
    { status:"approved" }, TEST_ADMIN_TOKEN, "198.51.100.104"
  );
  assert.equal(approval.status, 409);
  assert.equal(db.posts.get(post.id).status, "pending");
  assert.equal(db.moderationEvents.size, eventsBefore);
});

test("oversized and malformed JSON bodies are rejected before database writes", async () => {
  const before = db.reports.size;
  const oversized = await rawRequest(
    "POST",
    "/api/v1/reports",
    JSON.stringify({ label:"large-report", reason:"spam", details:"x".repeat(9000) }),
    undefined,
    "203.0.113.11"
  );
  assert.equal(oversized.status, 413);
  assert.equal(db.reports.size, before);
  const malformed = await rawRequest("POST", "/api/v1/reports", "{", undefined, "203.0.113.12");
  assert.equal(malformed.status, 400);
  assert.equal(db.reports.size, before);
});

test("concurrent requests cannot exceed the atomic per-IP report limit", async () => {
  const responses = await Promise.all(Array.from({ length:8 }, (_, i) =>
    request("POST", "/api/v1/reports", { label:"rate-" + i, reason:"spam" }, undefined, "198.51.100.44")
  ));
  const statuses = responses.map(x => x.status).sort((a,b) => a-b);
  assert.deepEqual(statuses, [201,201,201,201,201,429,429,429]);
});
