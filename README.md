# GadgetCare App (Tauri v2 — Full Online via Server Web)

GadgetCare as a **native app** for **Windows, macOS (Intel & Apple Silicon),
Linux and Android (APK)**. Built with **Tauri v2 (Rust)** — the shell is real
Rust code compiled per platform, and the UI is React/TypeScript bundled
**inside** the app (nothing is loaded from a website).

Since **v0.1.5** the app runs in **FULL ONLINE mode against the SAME server
as the GadgetCare web app** (default: `https://gadgetcare.vercel.app`) —
same accounts, same database, same data. Sign in with your **web account**
and everything you do in the app appears on the web instantly (and vice
versa). No separate server to deploy.

Since **v0.1.6** the app is **LOGIN-ONLY: registration is locked**. The online
mode authenticates with a **server session token** (`rbm_session` cookie), so
OWNER accounts are created **on the web** (`https://gadgetcare.vercel.app/signup`)
and then used to sign in on any device. The login screen shows a locked
"Pendaftaran dikunci" box with a copy-able sign-up address.

```
+----------------------------------------------------------+
|  GadgetCare native app (this repo)                       |
|                                                          |
|  RUST CORE (src-tauri)      NATIVE UI (src)              |
|  main.rs / lib.rs           Login / Register / Connect   |
|  api_fetch bridge (reqwest) Shell (topbar + sidebar)     |
|  Cargo.toml                 Dashboard / Servis / Kas     |
|        |                    Gudang / Pelanggan / Settings|
|        v                         |                       |
|  window + system webview         | design system RBM     |
|                                  | (= original web look) |
|                                  v                       |
|              lib/remote-store.ts — optimistic in-memory  |
|              store; reads mapped from web API, writes    |
|              sent straight to the web API endpoints      |
+----------------------------||----------------------------+
                             ||  HTTPS (session cookie rbm_session,
                             ||   captured & replayed by the bridge)
                             vv
               GADGETCARE WEB SERVER  (gadgetcare.vercel.app)
               Next.js API routes + Neon PostgreSQL —
               /api/auth/*, /api/services, /api/customers,
               /api/items, /api/kas, /api/sparepart-usages, ...
```

Key points:

- **Same server as the web (v0.1.5)**: the app talks to the web deployment's
  own API (`/api/*`). Create a service on your phone — it appears on the web
  seconds later; the app refreshes automatically every 30 s, on reconnect,
  and after each write.
- **Native HTTP bridge**: requests go through a Rust `reqwest` command
  (`api_fetch`), so there is no CORS problem and no webview cookie quirks;
  the session cookie is captured from `Set-Cookie`, stored on the device,
  and replayed on every request.
- **Native**: the executable is compiled Rust (`.exe`/`.msi`/`.dmg`/`.deb`/`.apk`);
  the UI is the replicated original web design (`src/styles/rbm.css`).
- **Full-featured modules**: service queue (invoice, detail, copy-note,
  technician, payment methods, status flow ANTRI → PROSES → SELESAI →
  DIAMBIL via the web's own `finish` / `taken` / `refund` endpoints),
  cash (categories, filters, edit/delete), warehouse (device/sparepart/product,
  storage locations, min-stock alerts, stock in/out + history), customers
  (search, detail + service history, WhatsApp quick chat), dashboard (monthly
  summary, unpaid bills, 6-month profit chart, assets, low-stock warnings),
  **reports (v0.1.7)**: monthly recap with month picker, cash-in/out/net-profit
  vs last month, cash by category, by technician, payment methods, queue
  status, top-5 customers, plus **one-tap CSV export** (services / cash /
  customers / items copied to clipboard, `;`-separated for Excel/Sheets) and
  **bills (v0.1.7)**: all unpaid services across months (oldest first),
  outstanding total, WhatsApp reminder with an auto-filled message, and
  settle-from-list (CASH / TRANSFER / QRIS).
- **Offline tolerance**: without internet the UI still shows the last data and
  writes are queued and re-sent automatically; the topbar chip shows
  `Online / n tertunda / Offline`.
- **Migration**: upgrading from v0.1.3 (offline)? If the server account is
  still empty the app offers to upload the old on-device data once
  (Settings → *Unggah Data Lama*).
- **Two languages** (ID/EN) and **dark/light theme**, same as the web.
- **Modern-OS polish (v0.1.8)**: instant dark splash (no white flash on boot),
  lazy-loaded modules (smaller initial bundle, faster start on low-end
  devices), translucent blurred topbar, themed thin scrollbars on desktop
  (touch devices keep the web's hidden scrollbars), native-feel press
  feedback on buttons, `prefers-reduced-motion` support, keyboard
  `:focus-visible` rings, safe-area padding for Android 15 edge-to-edge /
  home-indicator, and macOS overlay titlebar (traffic lights integrated,
  content padded automatically).

## Repo layout

| Path | What it is |
| --- | --- |
| `src/` | React + Vite + Tailwind frontend (native UI) |
| `src/styles/rbm.css` | Design system copied from the original web app |
| `src/lib/remote-store.ts` | Full-online data layer (web API mapping + memory mirror + retry queue) |
| `src/lib/api.ts` | API client (native HTTP bridge, session cookie, auth endpoints) |
| `src/lib/config.ts` | Server URL (default `https://gadgetcare.vercel.app`, changeable in Settings) |
| `src/lib/local-db.ts` | Types + one-time migration source for old v0.1.3 data |
| `src/components/rbm/` | UI replicas: ServerSetup, Login, Shell, Dashboard, Service, Kas, Items, Customers, Settings |
| `src-tauri/src/lib.rs` | Tauri v2 shell + `api_fetch` HTTP bridge (reqwest, rustls) |
| `src-tauri/` | Config, capabilities, committed `icons/icon.png` |
| `scripts/gen_icon.py` | Fallback 1024x1024 icon generator (pure Python) |
| `scripts/patch_android_signing.py` | Injects env-var based signing into the generated Android gradle project |
| `.github/workflows/release.yml` | CI: builds desktop bundles + Android APKs, publishes a Release on `v*` tags |

## 1. Run the app

```bash
npm install
npx tauri icon src-tauri/icons/icon.png   # one-time icon set
npm run tauri dev
```

First launch flow:

1. The app connects to `https://gadgetcare.vercel.app` (the same server as
   the web). The address can be changed in Settings or on the connect screen.
2. **Masuk** with your **GadgetCare web account** (email + password).
   Registration is locked in the app — create the OWNER account on the web
   (`https://gadgetcare.vercel.app/signup`), the login screen has a
   copy button for the address.
3. Old v0.1.3 data on the device is offered for one-time upload if the
   server account is still empty.

## 2. Build locally

```bash
npm run tauri build          # desktop installers in src-tauri/target/release/bundle/
npm run tauri android init   # one-time
python3 scripts/patch_android_signing.py src-tauri/gen/android/app/build.gradle.kts
npm run tauri android build  # APKs
```

## 3. Build with GitHub Actions (recommended)

- **Manual**: repo → Actions → Release → Run workflow (artifacts on the run page).
- **Release**: push a tag to also publish a GitHub Release with all files:

```bash
git tag v0.1.6 && git push origin v0.1.6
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

## 4. Where the data lives

- **Server**: the GadgetCare web deployment (Neon PostgreSQL behind
  `gadgetcare.vercel.app/api/*`) — the single source of truth, shared with
  the web app.
- **Device**: only the session cookie (`gc.server.cookie`), cached user
  (`gc.server.user`), a short-lived in-memory mirror of server data, and a
  retry queue (`gc.server.retry`) for writes made while offline.
- Old v0.1.3 local keys are read once for migration, then cleared.

## 5. Security notes

- The server enforces authentication on every `/api/*` data route
  (session cookie). The app stores the cookie locally; sign out clears it.
- **Registration is locked inside the app (v0.1.6)**: the app never calls
  `/api/auth/register`, so new stores can only be created from the web where
  they belong. Hand out devices to staff with confidence — they can sign in
  with existing accounts but cannot spawn new ones.
- Use a private/HTTPS server URL if you change the default server in Settings.
- For full control (own domain, backups, user management) deploy the web app
  on your own Vercel account and point the app at that URL.
