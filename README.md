# GadgetCare App (Tauri v2 — Native Offline UI + Server Sync)

GadgetCare as a **native app** for **Windows, macOS (Intel & Apple Silicon),
Linux and Android (APK)**. Built with **Tauri v2 (Rust)** — the shell is real
Rust code compiled per platform, and the UI is React/TypeScript bundled
**inside** the app, so every screen renders **offline** (nothing is fetched
from a website). Since v0.1.3 the app is also **sync-capable**: data stays on
the device offline-first and replicates to your server when online.

```
+----------------------------------------------------------+
|  GadgetCare native app (this repo)                       |
|                                                          |
|  RUST CORE (src-tauri)     NATIVE UI (src, offline)      |
|  main.rs / lib.rs          Login / Register              |
|  Cargo.toml                Shell (topbar + sidebar)      |
|  tauri.conf.json           Dashboard / Servis / Kas      |
|        |                   Gudang / Pelanggan / Settings |
|        v                        |                        |
|  window + system webview        |  design system RBM     |
|                                 |  = copy of the original|
|                                 |  GadgetCare web styles |
|                                 v                        |
|                    data stored on device (localStorage)  |
|                    lib/local-db.ts - no server needed    |
|                                 |                        |
|                                 v  when ONLINE           |
|                    lib/sync.ts - push/pull outbox to     |
|                    server (/api/sync/*, last-write-wins) |
+----------------------------------------------------------+
```

Key points:

- **Native**: the executable is compiled Rust (`.exe`/`.msi`/`.dmg`/`.deb`/`.apk`).
- **Original web design**: `src/styles/rbm.css` is the design system copied from
  the GadgetCare web app (same `t-*` classes, colors, fonts, layout), and the
  screens replicate the real web views (login panel, dashboard cards & tables,
  service queue, cash, warehouse, customers).
- **Full-featured modules (v0.1.3)**:
  - *Servis*: create/edit/delete notes, full detail view, copy-note, technician,
    down payment, payment methods (Cash/Transfer/QRIS/Tempo), mark-paid with
    automatic cash-in, status flow incl. automatic refund entry.
  - *Kas*: month filters, categories (SERVIS/PENJUALAN/MODAL/SUPPLIER/GAJI/
    SEWA/CAPEX/LAIN/REFUND), search, edit/delete entries.
  - *Gudang*: device/sparepart/product tabs, edit items, storage locations,
    min-stock alerts + low-stock filter, stock in/out with movement history.
  - *Pelanggan*: search, edit, detail with service history, WhatsApp quick chat.
  - *Dashboard*: monthly summary + unpaid bills, 6-month profit bar chart,
    service status, store assets, low-stock warnings, note service table.
- **Offline**: UI + data live on the device. Accounts, services, cash entries,
  warehouse items and customers are stored in `localStorage` via
  `src/lib/local-db.ts` - the app works with zero internet.
- **Server sync (optional)**: `src/lib/sync.ts` queues every change in an
  outbox and pushes/pulls to `/api/sync/push` + `/api/sync/pull` when online
  (auto: on start, on reconnect, after changes, every 2 min). Merge is
  last-write-wins on `updatedAt`; deletes are tombstones. A ready-to-run
  zero-dependency reference server is in [`server-sync/`](server-sync/).
  Sync status is always visible as a chip in the topbar; configure the server
  in **Settings → Server & Sinkronisasi** (URL, test connection, server login,
  sync now, auto-sync toggle).
- **New app icon (v0.1.3)**: real artwork committed at
  `src-tauri/icons/icon.png`; CI uses it directly (fallback: `scripts/gen_icon.py`).
- **Two languages**: Indonesian/English switcher (`src/lib/i18n.ts`), same
  behavior as the web (ID default).
- **Dark & light theme**: defaults to dark, toggle in the topbar or Settings.

## Repo layout

| Path | What it is |
| --- | --- |
| `src/` | React + Vite + Tailwind frontend (native offline UI) |
| `src/styles/rbm.css` | Design system copied from the original web app |
| `src/lib/local-db.ts` | Offline data layer (accounts, services, kas, items, customers, movements, outbox) |
| `src/lib/sync.ts` | Sync engine (outbox push/pull, auto-sync, status store) |
| `src/components/rbm/` | UI replicas: LoginView, SignupView, Shell, DashboardView, ServiceView, KasView, ItemsView, CustomersView, SettingsView |
| `server-sync/` | Reference sync server (`node server.mjs`) + API contract |
| `src-tauri/` | Tauri v2 shell (Rust window, config, capabilities, committed `icons/icon.png`) |
| `scripts/gen_icon.py` | Fallback 1024x1024 icon generator (pure Python, no deps) |
| `scripts/patch_android_signing.py` | Injects env-var based signing into the generated Android gradle project |
| `.github/workflows/release.yml` | CI: builds desktop bundles + Android APKs, publishes a Release on `v*` tags |

## 1. Prerequisites

- **Node.js 20+** and npm
- **Rust** (stable) - https://rustup.rs
- Desktop Linux only: `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`
- Android builds only: Android SDK + NDK, set `ANDROID_HOME` and `ANDROID_NDK_HOME`
  (easiest path: skip local Android builds and use GitHub Actions, see below)

## 2. First run (no server needed)

1. Open the app - **Daftar Akun Baru** (register) creates the OWNER account
   directly on the device (offline).
2. Log in with that account. Everything then works without internet:
   service queue, cash, warehouse, customers, dashboard - all stored locally.
3. **Settings > Data & Penyimpanan > Hapus Data Lokal** resets services/cash/
   items/customers (accounts are kept).

## 3. Server sync (optional)

1. Run the reference server: `cd server-sync && SYNC_TOKEN=secret node server.mjs`
   (or implement the contract in your own backend - see `server-sync/README.md`).
2. In the app: **Pengaturan → Server & Sinkronisasi** → fill the server URL,
   **Uji koneksi**, optionally **Masuk ke server** with your OWNER web account,
   then **Sinkronkan sekarang**. Auto-sync is ON by default.
3. The topbar chip shows the live status: pending count while offline,
   "Tersinkron" after a successful pass, errors in red with a reason.

## 4. Run locally (desktop)

```bash
npm install

# icon set for the Rust build (uses the committed src-tauri/icons/icon.png)
npx tauri icon src-tauri/icons/icon.png

npm run tauri dev
```

## 5. Build locally

```bash
npm run tauri build          # desktop: installers in src-tauri/target/release/bundle/

npm run tauri android init   # one-time: generates src-tauri/gen/android
npx tauri icon src-tauri/icons/icon.png
python3 scripts/patch_android_signing.py src-tauri/gen/android/app/build.gradle.kts
npm run tauri android build  # APKs in src-tauri/gen/android/app/build/outputs/apk/
```

For Android release builds, export a keystore (see script header):
`TAURI_ANDROID_KEYSTORE_PATH`, `TAURI_ANDROID_KEYSTORE_PASSWORD`,
`TAURI_ANDROID_KEY_ALIAS`, `TAURI_ANDROID_KEY_PASSWORD`.

## 6. Build with GitHub Actions (recommended)

No local toolchain needed - the `Release` workflow builds everything:

- **Manual**: GitHub repo -> **Actions** -> **Release** -> **Run workflow**.
  Artifacts appear on the workflow run page.
- **Release**: push a tag to also publish a GitHub Release with all files:

```bash
git tag v0.1.3
git push origin v0.1.3
```

Artifacts per run:

| OS | Files |
| --- | --- |
| Windows | `.msi`, NSIS `.exe` installer |
| macOS | universal `.dmg` (runs on Intel AND Apple Silicon) |
| Linux | `.deb`, `.rpm`, `.AppImage` |
| Android | signed APKs (`universal`, `arm64-v8a`, `armeabi-v7a`, `x86_64`) |

### Installing the Android APK

1. Copy `app-universal-release.apk` (or `app-aarch64-release.apk` on modern
   phones) to the device and open it.
2. Android will ask to allow installs from this source - accept once.
3. The CI keystore is ephemeral (`gadgetcare-ci-2026`, alias `gadgetcare`);
   generated fresh on every build, so **updates must be installed by
   uninstalling the previous build first** (signature changes). For a stable
   signing key, create your own keystore once and upload it as GitHub secrets,
   then swap the `Create signing keystore` step for secret-based values.

### macOS Gatekeeper

The DMG is unsigned. First launch: right-click the app -> Open, or run
`xattr -cr /Applications/GadgetCare.app`. Windows SmartScreen similarly needs
"More info -> Run anyway" until you code-sign.

## 7. Where the data lives

- Accounts + session: `gc.local.accounts` / `gc.local.session` (localStorage).
- Modules: `gc.local.services`, `gc.local.kas`, `gc.local.items`,
  `gc.local.movements`, `gc.local.customers` - written by `src/lib/local-db.ts`,
  read directly by each view. Marking a service `DIAMBIL`/paid auto-records a
  cash-in entry; `REFUND` auto-records a cash-out refund, like the web app.
- Sync state: `gc.local.outbox` (pending changes), `gc.local.syncMeta`
  (last pull time, device id).
- Records carry `updatedAt` + `deleted` tombstones so sync can merge safely.

## 8. Security notes

- The app stores no server credentials beyond what you type for the optional
  server login; offline passwords live on-device (localStorage) - this is a
  local-first store, not a shared database.
- Data can be wiped any time from Settings or by uninstalling the app.
- For production sync use HTTPS, and set `SYNC_TOKEN` on the reference server
  to require a bearer token.
