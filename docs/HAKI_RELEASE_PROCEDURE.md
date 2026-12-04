# HAKI Mobile — Production Release & Build Procedure

This document specifies the exact, reproducible build and release procedures for **HAKI** (`com.mysticai.haki`) on Android via Capacitor.

---

## 1. Application Identity & Metadata

- **Application Name:** HAKI
- **Application ID:** `com.mysticai.haki`
- **Current Version Name:** `1.0.0`
- **Current Version Code:** `1`
- **Target SDK:** Android 35
- **Minimum SDK:** Android 24 (Android 7.0 Nougat)
- **Primary Canvas Color:** `#0B0B0E` (Obsidian OLED)
- **Primary Accent:** `#F5E6D3` (Warm Cream)

---

## 2. Prerequisites & Toolchain

- **Node.js:** >= 20.0.0 (Node 22.16 LTS verified)
- **Package Manager:** npm >= 10.0.0
- **Capacitor CLI:** `@capacitor/cli@8.6.2`
- **Android SDK:** Platforms `android-35`, Build-tools `35.0.0`
- **Java Development Kit:** JDK 21+ (Java 25 verified with Gradle 8.14.3)
- **Gradle Version:** Gradle Wrapper `8.14.3`

---

## 3. Fast Development Build & Sync

For local testing and verification:

```powershell
# 1. Build optimized web bundle
npm run build

# 2. Mirror web assets and update native plugin linkage
npx cap sync android

# 3. Assemble debug APK
cd android
./gradlew.bat assembleDebug
```

The compiled debug APK will be located at:
`android/app/build/outputs/apk/debug/app-debug.apk`

---

## 4. Production Keystore Setup (One-Time)

Generate the production signing key using Java `keytool`:

```bash
keytool -genkeypair -v \
  -keystore haki-release.keystore \
  -alias haki-release-key \
  -keyalg RSA \
  -keysize 4096 \
  -validity 10000 \
  -dname "CN=HAKI Athlete, OU=Mobile, O=Mystic AI, C=US"
```

Store `haki-release.keystore` in a secure location (never commit to git).

---

## 5. Gradle Release Signing Configuration

Set the release credentials in your global `~/.gradle/gradle.properties` or provide them via environment variables:

```properties
HAKI_RELEASE_STORE_FILE=/path/to/haki-release.keystore
HAKI_RELEASE_STORE_PASSWORD=your_secure_store_password
HAKI_RELEASE_KEY_ALIAS=haki-release-key
HAKI_RELEASE_KEY_PASSWORD=your_secure_key_password
```

`android/app/build.gradle` automatically binds these properties when present:

```groovy
signingConfigs {
    release {
        if (project.hasProperty('HAKI_RELEASE_STORE_FILE')) {
            storeFile file(HAKI_RELEASE_STORE_FILE)
            storePassword HAKI_RELEASE_STORE_PASSWORD
            keyAlias HAKI_RELEASE_KEY_ALIAS
            keyPassword HAKI_RELEASE_KEY_PASSWORD
        }
    }
}
```

---

## 6. Building Signed Production Artifacts

### A. Signed Android App Bundle (AAB for Google Play Store)

Google Play Store requires Android App Bundles (.aab) for production distribution:

```powershell
npm run build
npx cap sync android
cd android
./gradlew.bat bundleRelease
```

Generated artifact:
`android/app/build/outputs/bundle/release/app-release.aab`

### B. Signed Release APK (Direct Device Sideloading)

```powershell
cd android
./gradlew.bat assembleRelease
```

Generated artifact:
`android/app/build/outputs/apk/release/app-release.apk`

---

## 7. Pre-Flight Release Quality Checklist

Before submitting to Google Play:

1. [x] **Branding Verification:** Exclusively named HAKI, no legacy strings.
2. [x] **Theme Consistency:** `#0B0B0E` status bar and window background with zero white flash.
3. [x] **Edge-to-Edge System UI:** Window insets configured with `WindowCompat.setDecorFitsSystemWindows(window, false)`.
4. [x] **Permissions Audit:** Declares only `INTERNET`, `VIBRATE`, `WAKE_LOCK`, `POST_NOTIFICATIONS`. No invasive permissions.
5. [x] **Security Hardening:** `allowBackup="false"`, `usesCleartextTraffic="false"`, `allowMixedContent="false"`.
6. [x] **ProGuard / R8 Rules:** Preserves all 11 Capacitor plugins and JavaScript bridge interfaces.
7. [x] **Accessibility & Contrast:** All interactive tap targets >= 44px, all text meets WCAG 2.1 AA (Primary button ratio 15.4:1).
8. [x] **Zero Console Errors:** Verified in live headless Chromium runs across all 5 destinations.
9. [x] **Performance Optimization:** Code-split into vendor chunks, main bundle under 275 kB, 60fps data downsampling.
10. [x] **Local Vault Privacy:** 100% offline-first architecture with native JSON export/import and atomic rollback.

