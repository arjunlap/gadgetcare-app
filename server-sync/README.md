# GadgetCare — Sinkronisasi Server (Offline-First)

Aplikasi GadgetCare Native menyimpan **semua data di perangkat** dan tetap
berfungsi penuh tanpa internet. Saat online, aplikasi menyerahkan perubahan
ke server dan menarik perubahan dari perangkat lain. Dokumen ini menjelaskan
kontrak API yang dibutuhkan server serta cara menjalankan server referensi.

## Cara kerja

1. Setiap perubahan lokal (servis, pelanggan, item gudang, kas, pergerakan
   stok) dimasukkan ke **outbox** di perangkat.
2. Saat online (aplikasi dibuka, koneksi kembali, 4 detik setelah ada
   perubahan, dan tiap 2 menit), aplikasi menjalankan:
   - **PUSH**: kirim seluruh isi outbox ke `/api/sync/push`, lalu outbox
     dibersihkan bila berhasil.
   - **PULL**: ambil perubahan sejak sinkron terakhir lewat
     `/api/sync/pull?since=<ISO>` dan gabungkan dengan aturan
     **last-write-wins** (record dengan `updatedAt` terbaru yang menang).
3. Hapus bersifat *tombstone*: record tidak dihapus fisik, tapi ditandai
   `deleted: true` agar penghapusan ikut tersinkron.

## Kontrak API

Base URL diisi pengguna di **Pengaturan → Server & Sinkronisasi**. Semua
request memakai `credentials: include` (cookie sesi web, `rbm_session`) —
server wajib mengizinkan CORS dengan kredensial:

```
Access-Control-Allow-Origin: <origin aplikasi>
Access-Control-Allow-Credentials: true
Access-Control-Allow-Methods: GET, POST, OPTIONS
Access-Control-Allow-Headers: Content-Type, Authorization
```

### POST /api/sync/push

```json
{
  "deviceId": "abc123...",
  "changes": [
    { "entity": "service", "op": "put", "record": { "id": "...", "invoice": "INV-202601-0001", "updatedAt": "..." } },
    { "entity": "customer", "op": "del", "record": { "id": "...", "updatedAt": "..." } }
  ]
}
```

Respons `200`:

```json
{ "ok": true, "serverTime": "2026-01-30T08:00:00.000Z" }
```

`entity`: `service` | `customer` | `item` | `kas` | `movement`.
`op`: `put` (upsert record utuh) atau `del` (tombstone).
Server **boleh** menolak record yang lebih lama (`updatedAt` lebih kecil).

### GET /api/sync/pull?since=2026-01-01T00:00:00.000Z

Respons `200`:

```json
{
  "changes": [
    { "entity": "service", "op": "put", "record": { "...": "..." } }
  ],
  "serverTime": "2026-01-30T08:00:00.000Z"
}
```

Berisi **semua** record dengan `updatedAt > since` (termasuk tombstone
`deleted: true`). `serverTime` disimpan klien sebagai titik `since`
berikutnya. Saat pertama kali (`since` kosong) server mengirim seluruh data.

Kode status yang dibedakan aplikasi:
- `401` → sesi tidak valid (pengguna diminta login server di Pengaturan).
- `404` → server belum mendukung sinkronisasi.

## Menjalankan server referensi (tanpa mengubah web RBM)

```bash
cd server-sync
SYNC_TOKEN=rahasia PORT=8787 node server.mjs
```

Lalu di aplikasi: **Pengaturan → Server & Sinkronisasi**, isi alamat server
(mis. `https://sync.domain-anda.com`), uji koneksi, dan tekan
**Sinkronkan sekarang**. Endpoint kesehatan: `GET /api/health`.

> Server referensi ini menyimpan data sebagai satu file JSON
> (`sync-data/store.json`) — cocok untuk toko kecil/menengah dan untuk uji
> coba. Untuk produksi skala besar, implementasikan kontrak di atas di atas
> database (mis. Prisma + Neon di web RBM Anda).

## Integrasi ke web RBM (Next.js)

Jika ingin menyatukan ke aplikasi web RBM, buat dua route handler di
`app/api/sync/push/route.ts` dan `app/api/sync/pull/route.ts` yang mengikuti
kontrak di atas, autentikasi memakai sesi `rbm_session` yang sudah ada, dan
simpan ke tabel Prisma Anda (mis. tabel `SyncRecord(entity, id, data JSONB,
updatedAt, deleted)` — cukup satu tabel generik, tanpa mengubah skema lain).

## Privasi

Record dikirim apa adanya (JSON lengkap). Jika Anda memakai token, pertimbangkan
HTTPS + `SYNC_TOKEN` dan pembatasan per toko (`storeId`) sesuai kebutuhan Anda.
