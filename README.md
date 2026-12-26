# GadgetCare App (Tauri v2 — Full Online)

GadgetCare as a **native app** for **Windows, macOS (Intel & Apple Silicon),
Linux and Android (APK)**. Built with **Tauri v2 (Rust)** — the shell is real
Rust code compiled per platform, and the UI is React/TypeScript bundled
**inside** the app (nothing is loaded from a website). Since **v0.1.4** the app
runs in **FULL ONLINE mode**: all data (accounts, services, cash, warehouse,
customers, stock movements) lives on **your GadgetCare Server**, so every
device always sees the same, live data.

```
+----------------------------------------------------------+
|  GadgetCare native app (this repo)                       |
|                                                          |
|  RUST CORE (src-tauri)      NATIVE UI (src)              |
|  main.rs / lib.rs           Login / Register / Connect   |
|  Cargo.toml                 Shell (topbar + sidebar)     |
|  tauri.conf.json            Dashboard / Servis / Kas     |
|        |                    Gudang / Pelanggan / Settings|
|        v                         |                       |
|  window + system webview         | design system RBM     |
|                                  | (= original web look) |
|                                  v                       |
|              lib/remote-store.ts — optimistic in-memory  |
|              store; every read instant, every write sent |
|              straight to the server (Bearer token)       |
+----------------------------||----------------------------+
                             ||  HTTPS (Authorization: Bearer)
                             vv
               GADGETCARE SERVER  (server/server.mjs)
               auth + CRUD + bootstrap + import,
               zero-dependency Node.js, per-user data
```

Key points:

- **Full online (v0.1.4)**: server is the single source of truth. Create a
  service on your phone — it appears on your desktop seconds later; the app
  refreshes automatically every 30 s, on reconnect, and after each write.
- **Native**: the executable is compiled Rust (`.exe`/`.msi`/`.dmg`/`.deb`/`.apk`);
  the UI is the replicated original web design (`src/styles/rbm.css`).
- **Full-featured modules**: service queue (invoice, detail, copy-note,
  technician, DP, payment methods, status flow with automatic cash-in/refund),
  cash (categories, filters, edit/delete), warehouse (device/sparepart/product,
  storage locations, min-stock alerts, stock in/out + history), customers
  (search, detail + service history, WhatsApp quick chat), dashboard (monthly
  summary, unpaid bills, 6-month profit chart, assets, low-stock warnings).
- **Offline tolerance**: without internet the UI still shows the last data and
  writes are queued and re-sent automatically; the topbar chip shows
  `Online / n tertunda / Offline`.
- **Migration**: upgrading from v0.1.3 (offline)? On first server login the
  app offers to upload the old on-device data once (Settings → *Unggah Data
  Lama*).
- **Secure**: passwords hashed with scrypt, bearer session tokens (30 days),
  strict per-user data isolation on the server.
- **Two languages** (ID/EN) and **dark/light theme**, same as the web.

## Repo layout

| Path | What it is |
| --- | --- |
| `src/` | React + Vite + Tailwind frontend (native UI) |
| `src/styles/rbm.css` | Design system copied from the original web app |
| `src/lib/remote-store.ts` | Full-online data layer (memory mirror + server writes + retry queue) |
| `src/lib/api.ts` | API client (Bearer token, bootstrap, CRUD, connection status) |
| `src/lib/local-db.ts` | Types + one-time migration source for old v0.1.3 data |
| `src/components/rbm/` | UI replicas: ServerSetup, Login, Signup, Shell, Dashboard, Service, Kas, Items, Customers, Settings |
| `server/` | **GadgetCare Server** — zero-dependency Node.js backend (`server.mjs`, Dockerfile, deploy guide) |
| `src-tauri/` | Tauri v2 shell (Rust window, config, capabilities, committed `icons/icon.png`) |
| `scripts/gen_icon.py` | Fallback 1024x1024 icon generator (pure Python) |
| `scripts/patch_android_signing.py` | Injects env-var based signing into the generated Android gradle project |
| `.github/workflows/release.yml` | CI: builds desktop bundles + Android APKs, publishes a Release on `v*` tags |

## 1. Deploy the server first (required)

The app needs a reachable **GadgetCare Server**. Easiest options
(full guide: [`server/README.md`](server/README.md)):

```bash
# any machine with Node 18+:
node server/server.mjs          # listens on :8787, data in ./gadgetcare-data
```

Or Docker: `docker build -t gadgetcare-server server/ && docker run -d -p 8787:8787 -v gadgetcare-data:/data gadgetcare-server`
Or one click on **Railway / Render / Fly.io** (root directory `server`,
persistent disk on `/data`). Put HTTPS in front (Caddy/Nginx) in production.

## 2. Run the app

```bash
npm install
npx tauri icon src-tauri/icons/icon.png   # one-time icon set
npm run tauri dev
```

First launch flow (full online):

1. **Sambungkan ke Server** — enter your server URL (e.g. `https://gc.domainanda.com`), *Uji & Sambungkan*.
2. **Daftar Akun Baru** (first user on that server) or **Masuk**.
3. Old v0.1.3 data on the device is offered for one-time upload.

## 3. Build locally

```bash
npm run tauri build          # desktop installers in src-tauri/target/release/bundle/
npm run tauri android init   # one-time
python3 scripts/patch_android_signing.py src-tauri/gen/android/app/build.gradle.kts
npm run tauri android build  # APKs
```

## 4. Build with GitHub Actions (recommended)

- **Manual**: repo → Actions → Release → Run workflow (artifacts on the run page).
- **Release**: push a tag to also publish a GitHub Release with all files:

```bash
git tag v0.1.4 && git push origin v0.1.4
```

| OS | Files |
| --- | --- |
| Windows | `.msi`, NSIS `.exe` installer |
| macOS | universal `.dmg` (Intel AND Apple Silicon) |
| Linux | `.deb`, `.rpm`, `.AppImage` |
| Android | signed APKs (`universal`, `arm64-v8a`, `armeabi-v7a`, `x86_64`) |

Installing the Android APK: copy `app-universal-release.apk` to the phone and
open it. The CI keystore is ephemeral — uninstall the previous build first when
updating (signature changes). macOS Gatekeeper/Windows SmartScreen: right-click
→ Open / "More info → Run anyway" until you code-sign.

## 5. Where the data lives

- **Server** (`DATA_DIR/store.json`): users (scrypt hashes), sessions, and all
  business records per user — the single source of truth.
- **Device**: only the session token (`gc.server.token`), cached user,
  a short-lived in-memory mirror of server data, and a retry queue
  (`gc.server.retry`) for writes made while offline.
- Old v0.1.3 local keys are read once for migration, then cleared.

## 6. Security notes

- Always use HTTPS for the server in production; passwords are scrypt-hashed
  server-side; sessions are bearer tokens valid 30 days.
- Every user sees only their own records (per-user buckets).
- Back up `DATA_DIR/store.json` regularly.
