# GadgetCare App (Tauri v2 — Native Offline UI)

GadgetCare as a **native app** for **Windows, macOS (Intel & Apple Silicon),
Linux and Android (APK)**. Built with **Tauri v2 (Rust)** — the shell is real
Rust code compiled per platform, and the UI is React/TypeScript bundled
**inside** the app, so every screen renders **offline** (nothing is fetched
from a website).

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
+----------------------------------------------------------+
```

Key points:

- **Native**: the executable is compiled Rust (`.exe`/`.msi`/`.dmg`/`.deb`/`.apk`).
- **Original web design**: `src/styles/rbm.css` is the design system copied from
  the GadgetCare web app (same `t-*` classes, colors, fonts, layout), and the
  screens replicate the real web views (login panel, dashboard cards & tables,
  service queue, cash, warehouse, customers).
- **Offline**: UI + data live on the device. Accounts, services, cash entries,
  warehouse items and customers are stored in `localStorage` via
  `src/lib/local-db.ts` - the app works with zero internet.
- **Two languages**: Indonesian/English switcher (`src/lib/i18n.ts`), same
  behavior as the web (ID default).
- **Dark & light theme**: defaults to dark, toggle in the topbar or Settings.

## Repo layout

| Path | What it is |
| --- | --- |
| `src/` | React + Vite + Tailwind frontend (native offline UI) |
| `src/styles/rbm.css` | Design system copied from the original web app |
| `src/lib/local-db.ts` | Offline data layer (accounts, services, kas, items, customers) |
| `src/components/rbm/` | UI replicas: LoginView, SignupView, Shell, DashboardView, ServiceView, KasView, ItemsView, CustomersView, SettingsView |
| `src-tauri/` | Tauri v2 shell (Rust window, config, capabilities) |
| `scripts/gen_icon.py` | Generates the placeholder 1024x1024 icon (pure Python, no deps) |
| `scripts/patch_android_signing.py` | Injects env-var based signing into the generated Android gradle project |
| `.github/workflows/release.yml` | CI: builds desktop bundles + Android APKs, publishes a Release on `v*` tags |

## Repo layout

| Path | What it is |
| --- | --- |
| `src/` | React + Vite + Tailwind frontend (Login, Register, Dashboard, Settings, WebView overlay) |
| `src-tauri/` | Tauri v2 shell (Rust window, config, capabilities) |
| `scripts/gen_icon.py` | Generates the placeholder 1024x1024 icon (pure Python, no deps) |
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

## 3. Run locally (desktop)

```bash
npm install

# one-time: generate the icons required by the Rust build
python3 scripts/gen_icon.py src-tauri/icons/icon.png
npx tauri icon src-tauri/icons/icon.png

npm run tauri dev
```

## 4. Build locally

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

## 5. Build with GitHub Actions (recommended)

No local toolchain needed - the `Release` workflow builds everything:

- **Manual**: GitHub repo -> **Actions** -> **Release** -> **Run workflow**.
  Artifacts appear on the workflow run page.
- **Release**: push a tag to also publish a GitHub Release with all files:

```bash
git tag v0.1.0
git push origin v0.1.0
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

## 6. Where the data lives

- Accounts + session: `gc.local.accounts` / `gc.local.session` (localStorage).
- Modules: `gc.local.services`, `gc.local.kas`, `gc.local.items`,
  `gc.local.customers` - written by `src/lib/local-db.ts`, read directly by
  each view. Moving status to `DIAMBIL` auto-records a cash-in entry, like
  the web app does.
- Nothing leaves the device; there is no network permission use in the UI.

## 7. Replacing the placeholder icon

`scripts/gen_icon.py` draws a simple phone + bolt placeholder. To use the real
logo: drop a 1024x1024 `icon.png` at `src-tauri/icons/icon.png` and re-run
`npx tauri icon src-tauri/icons/icon.png` (CI does this automatically if you
commit your PNG - remove the `Generate app icon` steps from the workflow).

## 8. Security notes

- The app stores no server credentials; passwords in the offline data layer
  are kept on-device (localStorage) - this is a local-first single-device
  store, not a shared database.
- Data can be wiped any time from Settings or by uninstalling the app.
