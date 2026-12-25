# GadgetCare App (Tauri v2 Shell)

Native **login / register / dashboard** for the GadgetCare SaaS, packaged as a
Rust + Tauri v2 app for **Windows, macOS (Intel & Apple Silicon), Linux and
Android (APK)**. Everything else (POS, repair queue, purchasing, warehouse,
reports...) is the existing GadgetCare web app, embedded right inside the
window, sharing the same login session.

```
+----------------------------------------------------------+
|  GadgetCare shell (this repo, Rust + React webview)      |
|                                                          |
|  NATIVE                 EMBEDDED (iframe)                |
|  Login  Register        GadgetCare Next.js web app       |
|  Dashboard              served from your Vercel URL      |
|    |  ^                 POS / Servis / Gudang / ...      |
|    v  |  <--- session cookie shared, no second login --> |
|  HTTPS fetch to GadgetCare server (/api/auth/*, /api/dashboard)
+----------------------------------------------------------+
```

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

## 2. Point the app at your GadgetCare server

The shell is a client - it needs the deployed GadgetCare Next.js app (the
`arjunlap/gadgetcare` repo, with the Tauri CORS patch already committed in
`src/proxy.ts` + `src/lib/session.ts`):

1. Deploy `gadgetcare` to Vercel with a Neon PostgreSQL `DATABASE_URL` and
   `SESSION_SECRET` (see `PACKAGING-APK.md` in that repo).
2. Start this app: the first screen asks for the server URL
   (e.g. `https://gadgetcare.vercel.app`). It is stored on the device; you can
   change it any time via **Settings > Server**.
3. Optional: bake the URL in at build time via `VITE_SERVER_URL` env var, and
   the Settings screen remains as an override.

> The server must run HTTPS (Vercel does). Plain `http://` works only in
> desktop dev mode - Android release builds block cleartext traffic.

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

## 6. How the session flows

- Native screens call `POST /api/auth/login` etc. with `credentials: include`,
  so the server's `rbm_session` cookie is stored in the webview cookie jar.
  The gadgetcare server patch sets `SameSite=None; Secure` for Tauri origins,
  which makes the cookie usable inside the embedded web app too.
- "Buka Modul Web" opens the web app in an iframe; the web app sees the
  session immediately - **no second login**.
- `Keluar` calls `/api/auth/logout`, which clears the cookie for both worlds.

## 7. Replacing the placeholder icon

`scripts/gen_icon.py` draws a simple phone + bolt placeholder. To use the real
logo: drop a 1024x1024 `icon.png` at `src-tauri/icons/icon.png` and re-run
`npx tauri icon src-tauri/icons/icon.png` (CI does this automatically if you
commit your PNG - remove the `Generate app icon` steps from the workflow).

## 8. Security notes

- Session cookies are HMAC-signed server-side (see `src/lib/session.ts` in the
  gadgetcare repo); the shell stores no credentials, only the server URL.
- The CORS layer in `src/proxy.ts` whitelists only Tauri origins
  (`tauri://localhost`, `http(s)://tauri.localhost`, Vite dev port 5173).
