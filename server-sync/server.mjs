#!/usr/bin/env node
/* ============================================================
   GadgetCare Sync Server — implementasi REFERENSI (zero-dependency).
   Node.js >= 18. Jalankan:  node server.mjs
   Variabel lingkungan:
     PORT          (default 8787)
     SYNC_TOKEN    (opsional; jika diisi, klien harus kirim
                    Authorization: Bearer <SYNC_TOKEN>)
     SYNC_DATA_DIR (default ./sync-data — lokasi file store.json)

   Endpoint (kontrak yang dipakai aplikasi GadgetCare Native):
     GET  /api/health          -> { ok: true }
     POST /api/sync/push       -> { ok: true, serverTime }
          body: { deviceId, changes: [{ entity, op, record }] }
     GET  /api/sync/pull?since -> { changes: [...], serverTime }
          hasil: semua record dengan updatedAt > since

   entity: "service" | "customer" | "item" | "kas" | "movement"
   op    : "put" (simpan record penuh) | "del" (tombstone deleted:true)

   Catatan: server ini MENYIMPAN RECORD APA ADANYA (JSON). Jika Anda
   memakai web RBM (Next.js + Prisma), petakan record ke tabel database
   Anda sendiri atau jalankan server ini terpisah sebagai sync backend.
   ============================================================ */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const PORT = Number(process.env.PORT || 8787);
const TOKEN = process.env.SYNC_TOKEN || "";
const DATA_DIR = process.env.SYNC_DATA_DIR || "./sync-data";
const STORE = path.join(DATA_DIR, "store.json");

const ENTITIES = ["service", "customer", "item", "kas", "movement"];

/* ---------- penyimpanan JSON sederhana ---------- */
function loadStore() {
  try {
    return JSON.parse(fs.readFileSync(STORE, "utf8"));
  } catch {
    return { records: {} };
  }
}

function saveStore(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${STORE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, STORE);
}

function cors(res, req) {
  const origin = req.headers.origin || "*";
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 20_000_000) reject(new Error("payload too large"));
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve(null);
      }
    });
    req.on("error", reject);
  });
}

function authorized(req) {
  if (!TOKEN) return true;
  const h = req.headers.authorization || "";
  return h === `Bearer ${TOKEN}`;
}

const server = http.createServer(async (req, res) => {
  cors(res, req);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const route = url.pathname;

  try {
    /* ---------- health ---------- */
    if (req.method === "GET" && route === "/api/health") {
      return send(res, 200, { ok: true, serverTime: new Date().toISOString() });
    }

    if (!authorized(req)) return send(res, 401, { error: "Token sinkron tidak valid." });

    /* ---------- push ---------- */
    if (req.method === "POST" && route === "/api/sync/push") {
      const body = await readBody(req);
      if (!body || !Array.isArray(body.changes)) {
        return send(res, 400, { error: "Body harus { deviceId, changes: [...] }." });
      }
      const db = loadStore();
      const now = new Date().toISOString();
      for (const ch of body.changes) {
        if (!ENTITIES.includes(ch.entity)) continue;
        const rec = ch.record;
        if (!rec || !rec.id) continue;
        db.records[ch.entity] ??= {};
        if (ch.op === "del") {
          rec.deleted = true;
          rec.updatedAt = rec.updatedAt || now;
        }
        /* server menerima yang lebih baru saja (last-write-wins) */
        const cur = db.records[ch.entity][rec.id];
        if (!cur || String(rec.updatedAt || "") >= String(cur.updatedAt || "")) {
          db.records[ch.entity][rec.id] = rec;
        }
      }
      saveStore(db);
      return send(res, 200, { ok: true, serverTime: now });
    }

    /* ---------- pull ---------- */
    if (req.method === "GET" && route === "/api/sync/pull") {
      const since = url.searchParams.get("since") || "";
      const db = loadStore();
      const changes = [];
      for (const entity of ENTITIES) {
        const bucket = db.records[entity] || {};
        for (const rec of Object.values(bucket)) {
          const at = String(rec.updatedAt || rec.createdAt || "");
          if (since && at <= since) continue;
          changes.push({ entity, op: rec.deleted ? "del" : "put", record: rec });
        }
      }
      return send(res, 200, { changes, serverTime: new Date().toISOString() });
    }

    return send(res, 404, { error: `Endpoint tidak dikenal: ${route}` });
  } catch (err) {
    return send(res, 500, { error: String(err?.message || err) });
  }
});

server.listen(PORT, () => {
  console.log(`GadgetCare sync server berjalan di http://0.0.0.0:${PORT}`);
  console.log(`  data dir : ${path.resolve(DATA_DIR)}`);
  console.log(`  token    : ${TOKEN ? "(aktif)" : "(tidak dipakai)"}`);
});
