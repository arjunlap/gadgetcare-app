# GadgetCare Server — backend FULL ONLINE

Server resmi untuk aplikasi **GadgetCare Native v0.1.4+ (mode Full Online)**.
Semua data — akun, servis, kas, gudang, pelanggan, pergerakan stok — tersimpan
di server, sehingga semua perangkat (Windows, macOS, Linux, Android) selalu
memakai data yang sama secara real-time. Satu file `server.mjs`, **tanpa
dependency** (cukup Node.js 18+).

```
Aplikasi GadgetCare (native)  ──HTTPS/HTTP──>  GadgetCare Server  ──>  store.json
   Windows / macOS / Linux / Android              (file ini)            (database)
```

## Endpoint

| Method | Path | Auth | Keterangan |
| --- | --- | --- | --- |
| GET | `/api/health` | - | Cek server hidup |
| POST | `/api/auth/register` | - | Daftar akun OWNER `{storeName,email,password}` |
| POST | `/api/auth/login` | - | Masuk `{email,password}` → `{token,user}` |
| GET | `/api/auth/me` | Bearer | Profil sesi aktif |
| POST | `/api/auth/logout` | Bearer | Hapus sesi |
| GET | `/api/bootstrap` | Bearer | Seluruh data user sekaligus |
| PUT/POST | `/api/data/:entity/:id` | Bearer | Simpan record (upsert) |
| DELETE | `/api/data/:entity/:id` | Bearer | Hapus (tombstone) |
| POST | `/api/import` | Bearer | Import massal (migrasi data lama) |

`entity` = `service` \| `customer` \| `item` \| `kas` \| `movement`.
Autentikasi memakai header `Authorization: Bearer <token>` (token didapat saat
login/register, disimpan aman di perangkat). CORS terbuka (`*`) — aman karena
tanpa cookie.

## Cara deploy

### 1. VPS / komputer sendiri (paling sederhana)

```bash
node server.mjs                 # PORT=8787 DATA_DIR=./gadgetcare-data
# produksi (contoh pm2):
npm i -g pm2
PORT=8787 pm2 start server.mjs --name gadgetcare-server
pm2 save
```

Taruh di belakang HTTPS (mis. Caddy/Nginx + Let's Encrypt). Contoh Caddy:

```
gc.domainanda.com {
    reverse_proxy 127.0.0.1:8787
}
```

### 2. Docker

```bash
docker build -t gadgetcare-server .
docker run -d --name gadgetcare -p 8787:8787 -v gadgetcare-data:/data gadgetcare-server
```

### 3. Railway / Render / Fly.io (tanpa VPS)

- **Railway**: New Project → Deploy from GitHub repo `arjunlap/gadgetcare-app`
  → Root Directory `server` → Railway otomatis mendeteksi Dockerfile/Node.
  Set env `PORT` (Railway menyediakan otomatis) dan `DATA_DIR=/data`, lalu
  mount volume untuk `/data` agar data tidak hilang saat restart.
- **Render**: New Web Service → repo yang sama → Root Directory `server`
  → Build `node -v` → Start `node server.mjs`. Aktifkan **Persistent Disk**
  mount ke `/data`.
- **Fly.io**: `fly launch --dockerfile Dockerfile` di folder `server/`,
  lalu `fly volumes create data --size 1` dan mount ke `/data`.

> PENTING: data disimpan di `DATA_DIR` (default `./gadgetcare-data`).
> Di platform cloud, selalu pasang **persistent disk/volume** di `/data`.

## Setelah server berjalan

1. Buka aplikasi GadgetCare Native.
2. Di layar **Sambungkan ke Server** (atau Pengaturan → Server), isi alamat
   server, mis. `https://gc.domainanda.com`, lalu **Uji koneksi**.
3. **Daftar akun** (akun OWNER pertama) atau **masuk**.
4. Jika sebelumnya memakai v0.1.3 (offline), aplikasi menawarkan **mengunggah
   data lama dari perangkat ke server** secara otomatis.

## Keamanan

- Kata sandi di-hash `scrypt` + salt acak per user; token sesi berumur 30 hari.
- Setiap user (toko) hanya melihat data miliknya (isolasi per userId).
- Selalu gunakan HTTPS di produksi.
- Backup rutin file `DATA_DIR/store.json`.
- Untuk data berskala besar, migrasikan ke database (PostgreSQL/SQLite) dengan
  mempertahankan kontrak API yang sama.
