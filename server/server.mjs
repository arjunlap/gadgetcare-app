#!/usr/bin/env node
/* ============================================================
   GadgetCare Server — backend FULL ONLINE (zero-dependency).
   Node.js >= 18. Jalankan:  node server.mjs
   Variabel lingkungan:
     PORT      (default 8787)
     HOST      (default 0.0.0.0)
     DATA_DIR  (default ./gadgetcare-data — lokasi store.json)

   Semua data aplikasi (akun, servis, kas, gudang, pelanggan,
   pergerakan stok) tersimpan di server. Aplikasi GadgetCare
   Native v0.1.4+ berjalan FULL ONLINE di atas API ini.

   Endpoint:
     GET    /api/health                 (publik)
     POST   /api/auth/register          {storeName,email,password} -> {token,user}
     POST   /api/auth/login             {email,password}           -> {token,user}
     GET    /api/auth/me                (Bearer)                   -> {user}
     POST   /api/auth/logout            (Bearer)                   -> {ok}
     GET    /api/bootstrap              (Bearer) -> {user,data,serverTime}
     PUT    /api/data/:entity/:id       (Bearer, body=record) -> {ok,record}
     POST   /api/data/:entity           (Bearer, body=record) -> {ok,record}
     DELETE /api/data/:entity/:id       (Bearer)              -> {ok}
     POST   /api/import                 (Bearer, {data:{entity:[...]}}) -> {ok,imported}

   entity: "service" | "customer" | "item" | "kas" | "movement"
   Autentikasi: header  Authorization: Bearer <token>
   CORS terbuka (*); token bearer membuat wildcard aman (tanpa cookie).
   ============================================================ */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "0.0.0.0";
const DATA_DIR = process.env.DATA_DIR || process.env.SYNC_DATA_DIR || "./gadgetcare-data";
const STORE = path.join(DATA_DIR, "store.json");
const ENTITIES = ["service", "customer", "item", "kas", "movement"];
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 hari
const MAX_BODY = 25 * 1024 * 1024;

/* ---------------- penyimpanan JSON ---------------- */

let db = loadStore();
let saveTimer = null;

function emptyDb() {
  return { users: {}, sessions: {}, data: {} };
}

function loadStore() {
  try {
    const parsed = JSON.parse(fs.readFileSync(STORE, "utf8"));
    if (!parsed || typeof parsed !== "object") return emptyDb();
    parsed.users ??= {};
    parsed.sessions ??= {};
    parsed.data ??= {};
    return parsed;
  } catch {
    return emptyDb();
  }
}

function saveStoreNow() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${STORE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, STORE);
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      saveStoreNow();
    } catch (err) {
      console.error("Gagal menyimpan store:", err);
    }
  }, 150);
}

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    try {
      saveStoreNow();
    } catch {
      /* ignore */
    }
    process.exit(0);
  });
}

/* ---------------- util ---------------- */

function uid() {
  return crypto.randomBytes(12).toString("hex");
}

function nowISO() {
  return new Date().toISOString();
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString("hex");
}

function verifyPassword(password, salt, hash) {
  const a = Buffer.from(hashPassword(password, salt), "hex");
  const b = Buffer.from(String(hash), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function publicUser(u) {
  return { id: u.id, email: u.email, name: u.name, role: u.role, storeName: u.storeName ?? "", createdAt: u.createdAt };
}

function userBucket(userId) {
  db.data[userId] ??= {};
  const bucket = db.data[userId];
  for (const e of ENTITIES) bucket[e] ??= {};
  return bucket;
}

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(body);
}

function cors(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "86400");
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    let tooBig = false;
    req.on("data", (c) => {
      data += c;
      if (data.length > MAX_BODY) {
        tooBig = true;
        req.destroy();
      }
    });
    req.on("end", () => {
      if (tooBig) return resolve(undefined);
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve(undefined);
      }
    });
    req.on("error", () => resolve(undefined));
  });
}

function bearerToken(req) {
  const h = String(req.headers.authorization || "");
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : "";
}

function sessionUser(req) {
  const token = bearerToken(req);
  if (!token) return null;
  const sess = db.sessions[token];
  if (!sess) return null;
  if (sess.expiresAt && Date.now() > sess.expiresAt) {
    delete db.sessions[token];
    scheduleSave();
    return null;
  }
  const user = db.users[sess.userId];
  return user ? { user, token } : null;
}

function cleanExpiredSessions() {
  const now = Date.now();
  let changed = false;
  for (const [tok, s] of Object.entries(db.sessions)) {
    if (s.expiresAt && now > s.expiresAt) {
      delete db.sessions[tok];
      changed = true;
    }
  }
  if (changed) scheduleSave();
}

/* ---------------- handler ---------------- */

const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const route = url.pathname.replace(/\/+$/, "") || "/";

  try {
    /* ---------- info & health ---------- */
    if (req.method === "GET" && (route === "/" || route === "/api")) {
      return send(res, 200, {
        name: "GadgetCare Server",
        version: "1.0.0",
        mode: "full-online",
        time: nowISO(),
      });
    }
    if (req.method === "GET" && route === "/api/health") {
      cleanExpiredSessions();
      return send(res, 200, { ok: true, name: "GadgetCare Server", serverTime: nowISO() });
    }

    /* ---------- auth ---------- */
    if (req.method === "POST" && route === "/api/auth/register") {
      const body = await readBody(req);
      if (body === undefined) return send(res, 400, { error: "Body JSON tidak valid." });
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      const storeName = String(body.storeName ?? "").trim() || "Owner";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return send(res, 400, { error: "Format email tidak valid." });
      }
      if (password.length < 4) {
        return send(res, 400, { error: "Kata sandi minimal 4 karakter." });
      }
      if (Object.values(db.users).some((u) => u.email === email)) {
        return send(res, 409, { error: "Email sudah terdaftar. Silakan masuk." });
      }
      const salt = crypto.randomBytes(16).toString("hex");
      const user = {
        id: uid(),
        email,
        name: storeName,
        role: "OWNER",
        storeName,
        createdAt: nowISO(),
        salt,
        passHash: hashPassword(password, salt),
      };
      db.users[user.id] = user;
      userBucket(user.id);
      const token = uid() + uid();
      db.sessions[token] = { userId: user.id, expiresAt: Date.now() + SESSION_TTL_MS };
      scheduleSave();
      return send(res, 200, { token, user: publicUser(user), serverTime: nowISO() });
    }

    if (req.method === "POST" && route === "/api/auth/login") {
      const body = await readBody(req);
      if (body === undefined) return send(res, 400, { error: "Body JSON tidak valid." });
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      cleanExpiredSessions();
      const user = Object.values(db.users).find((u) => u.email === email);
      if (!user || !verifyPassword(password, user.salt, user.passHash)) {
        return send(res, 401, { error: "Email atau kata sandi salah." });
      }
      const token = uid() + uid();
      db.sessions[token] = { userId: user.id, expiresAt: Date.now() + SESSION_TTL_MS };
      scheduleSave();
      return send(res, 200, { token, user: publicUser(user), serverTime: nowISO() });
    }

    if (req.method === "GET" && route === "/api/auth/me") {
      const sess = sessionUser(req);
      if (!sess) return send(res, 401, { error: "Sesi tidak valid. Silakan masuk kembali." });
      return send(res, 200, { user: publicUser(sess.user) });
    }

    if (req.method === "POST" && route === "/api/auth/logout") {
      const token = bearerToken(req);
      if (token && db.sessions[token]) {
        delete db.sessions[token];
        scheduleSave();
      }
      return send(res, 200, { ok: true });
    }

    /* ---------- data (butuh Bearer) ---------- */
    const sess = sessionUser(req);
    const dataMatch = route.match(/^\/api\/data\/([a-z]+)(?:\/([^/]+))?$/);

    if (dataMatch) {
      if (!sess) return send(res, 401, { error: "Sesi tidak valid. Silakan masuk kembali." });
      const entity = dataMatch[1];
      if (!ENTITIES.includes(entity)) {
        return send(res, 400, { error: `Entity tidak dikenal: ${entity}. Gunakan: ${ENTITIES.join(", ")}.` });
      }
      const bucket = userBucket(sess.user.id);

      if (req.method === "PUT" || req.method === "POST") {
        const body = await readBody(req);
        if (body === undefined || typeof body !== "object") {
          return send(res, 400, { error: "Body JSON tidak valid." });
        }
        const id = String(dataMatch[2] ?? body.id ?? "").trim();
        if (!id) return send(res, 400, { error: "Record membutuhkan id." });
        const prev = bucket[entity][id] ?? null;
        const record = {
          ...prev,
          ...body,
          id,
          updatedAt: String(body.updatedAt ?? nowISO()),
        };
        if (body.deleted === true) record.deleted = true;
        bucket[entity][id] = record;
        scheduleSave();
        return send(res, 200, { ok: true, record, serverTime: nowISO() });
      }

      if (req.method === "DELETE") {
        const id = String(dataMatch[2] ?? "").trim();
        if (!id) return send(res, 400, { error: "Butuh id pada URL." });
        const now = nowISO();
        const prev = bucket[entity][id] ?? { id };
        const tombstone = { ...prev, id, deleted: true, updatedAt: now };
        bucket[entity][id] = tombstone;
        scheduleSave();
        return send(res, 200, { ok: true, record: tombstone, serverTime: now });
      }

      if (req.method === "GET") {
        const list = Object.values(bucket[entity]);
        return send(res, 200, { data: list, serverTime: nowISO() });
      }
    }

    /* ---------- bootstrap: seluruh data sekali ambil ---------- */
    if (req.method === "GET" && route === "/api/bootstrap") {
      if (!sess) return send(res, 401, { error: "Sesi tidak valid. Silakan masuk kembali." });
      const bucket = userBucket(sess.user.id);
      const data = {};
      for (const e of ENTITIES) data[e] = Object.values(bucket[e]);
      return send(res, 200, { user: publicUser(sess.user), data, serverTime: nowISO() });
    }

    /* ---------- import massal (migrasi data lokal -> server) ---------- */
    if (req.method === "POST" && route === "/api/import") {
      if (!sess) return send(res, 401, { error: "Sesi tidak valid. Silakan masuk kembali." });
      const body = await readBody(req);
      if (body === undefined || typeof body !== "object" || !body.data || typeof body.data !== "object") {
        return send(res, 400, { error: "Body harus { data: { entity: [record...] } }." });
      }
      const bucket = userBucket(sess.user.id);
      let imported = 0;
      for (const entity of ENTITIES) {
        const list = body.data[entity];
        if (!Array.isArray(list)) continue;
        for (const rec of list) {
          if (!rec || typeof rec !== "object" || !rec.id) continue;
          const id = String(rec.id);
          const prev = bucket[entity][id];
          if (!prev || String(rec.updatedAt ?? "") >= String(prev.updatedAt ?? "")) {
            bucket[entity][id] = { ...rec, id };
            imported += 1;
          }
        }
      }
      scheduleSave();
      return send(res, 200, { ok: true, imported, serverTime: nowISO() });
    }

    return send(res, 404, { error: `Endpoint tidak dikenal: ${req.method} ${route}` });
  } catch (err) {
    console.error("Kesalahan server:", err);
    return send(res, 500, { error: String(err?.message || err) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`GadgetCare Server (full-online) berjalan di http://${HOST}:${PORT}`);
  console.log(`  data dir : ${path.resolve(DATA_DIR)}`);
  console.log(`  entitas  : ${ENTITIES.join(", ")}`);
  console.log("  Endpoint : /api/health, /api/auth/*, /api/bootstrap, /api/data/*, /api/import");
});
