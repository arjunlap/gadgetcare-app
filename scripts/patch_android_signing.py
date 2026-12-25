#!/usr/bin/env python3
"""Inject a release signingConfig into the Tauri-generated Android gradle file.

Tauri's `tauri android init` template builds UNSIGNED release APKs. This patch
adds a signing config that reads environment variables, so CI can inject a
keystore without committing secrets:

  TAURI_ANDROID_KEYSTORE_PATH       path to .keystore / .jks
  TAURI_ANDROID_KEYSTORE_PASSWORD   keystore password
  TAURI_ANDROID_KEY_ALIAS           key alias
  TAURI_ANDROID_KEY_PASSWORD        key password

If the env vars are absent the config is inert (same as before: unsigned).

Usage:
  python3 scripts/patch_android_signing.py src-tauri/gen/android/app/build.gradle.kts
"""

import sys

SIGNING_BLOCK = """    signingConfigs {
        create("release") {
            val ksPath = System.getenv("TAURI_ANDROID_KEYSTORE_PATH")
            if (ksPath != null) {
                storeFile = file(ksPath)
                storePassword = System.getenv("TAURI_ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("TAURI_ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("TAURI_ANDROID_KEY_PASSWORD")
            }
        }
    }
"""


def main(path: str) -> int:
    with open(path, encoding="utf-8") as f:
        src = f.read()

    if "signingConfigs" in src:
        print("signing config already present, nothing to do")
        return 0

    marker = "    buildTypes {"
    if marker not in src:
        print("ERROR: buildTypes block not found; the Tauri template may have changed.", file=sys.stderr)
        return 1
    src = src.replace(marker, SIGNING_BLOCK + marker, 1)

    rel = 'getByName("release") {'
    if rel not in src:
        print("ERROR: release buildType not found; the Tauri template may have changed.", file=sys.stderr)
        return 1
    src = src.replace(
        rel,
        rel
        + '\n            if (System.getenv("TAURI_ANDROID_KEYSTORE_PATH") != null) {'
        + '\n                signingConfig = signingConfigs.getByName("release")'
        + "\n            }",
        1,
    )

    with open(path, "w", encoding="utf-8") as f:
        f.write(src)
    print(f"release signingConfig injected into {path}")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("usage: patch_android_signing.py <build.gradle.kts>", file=sys.stderr)
        sys.exit(2)
    sys.exit(main(sys.argv[1]))
