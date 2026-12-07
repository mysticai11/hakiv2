const {
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
} = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const HAKI_PROGUARD_MARKER = '# HAKIV2 Release R8 Keep Rules';
const HAKI_PROGUARD_RULES = `
${HAKI_PROGUARD_MARKER}
-keep class app.haki.strength.** { *; }
-keep class expo.modules.** { *; }
-keep class expo.modules.ExpoModulesPackageList { *; }
-keep class expo.modules.ExpoModulesV2ModuleList { *; }
-keep class expo.modules.hakiresttimer.** { *; }
-keep class expo.modules.hakivaultbackup.** { *; }
-keep class expo.modules.hakivaultbackup.HakiVaultCrypto { *; }
-keep class expo.modules.sqlite.** { *; }
-keep class net.zetetic.** { *; }
-keep class org.sqlite.** { *; }
-keep class com.lodev09.truesheet.** { *; }
-keep class com.reactnative.skia.** { *; }
-keep class com.turbohaptics.** { *; }
-keep class com.reactnativekeyboardcontroller.** { *; }
-keep class com.swmansion.** { *; }
-keep class com.horcrux.svg.** { *; }
-keep class com.th3rdwave.safeareacontext.** { *; }
`;

function setGradleProp(props, key, value) {
  const existing = props.find((p) => p.type === 'property' && p.key === key);
  if (existing) {
    existing.value = value;
  } else {
    props.push({ type: 'property', key, value });
  }
}

/**
 * Expo CNG Config Plugin — Release Android Hardening:
 * 1. Injects R8 / ProGuard keep rules into `android/app/proguard-rules.pro` across `--clean` prebuilds.
 * 2. Sets `android.packagingOptions.pickFirsts` & `excludes` in `gradle.properties` to prevent
 *    duplicate `libc++_shared.so` / `libfbjni.so` / `META-INF` conflicts across SQLCipher, Skia, Reanimated, and TrueSheet.
 * 3. Wires optional release keystore signing via environment variables (`HAKI_UPLOAD_STORE_FILE`, etc.)
 *    in `android/app/build.gradle` for GitHub Actions & local signed Release APKs without touching secrets.
 */
function withHakiAndroidReleaseHardening(config) {
  config = withGradleProperties(config, (mod) => {
    setGradleProp(mod.modResults, 'android.enableMinifyInReleaseBuilds', 'false');
    setGradleProp(
      mod.modResults,
      'android.packagingOptions.pickFirsts',
      '**/libc++_shared.so'
    );
    setGradleProp(
      mod.modResults,
      'android.packagingOptions.excludes',
      'META-INF/AL2.0,META-INF/LGPL2.1,META-INF/LICENSE*,META-INF/NOTICE*,META-INF/*.kotlin_module'
    );
    return mod;
  });

  config = withAppBuildGradle(config, (mod) => {
    let contents = mod.modResults.contents;
    if (!contents.includes('HAKI_UPLOAD_STORE_FILE')) {
      const releaseSigningBlock = `        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
        release {
            if (System.getenv("HAKI_UPLOAD_STORE_FILE")) {
                storeFile file(System.getenv("HAKI_UPLOAD_STORE_FILE"))
                storePassword System.getenv("HAKI_UPLOAD_STORE_PASSWORD")
                keyAlias System.getenv("HAKI_UPLOAD_KEY_ALIAS")
                keyPassword System.getenv("HAKI_UPLOAD_KEY_PASSWORD")
            } else {
                storeFile file('debug.keystore')
                storePassword 'android'
                keyAlias 'androiddebugkey'
                keyPassword 'android'
            }
        }`;
      contents = contents.replace(
        /        debug \{\n            storeFile file\('debug\.keystore'\)\n            storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n        \}/,
        releaseSigningBlock
      );
      contents = contents.replace(
        /(buildTypes \{\n[\s\S]*?release \{\n(?:(?!signingConfig)[\s\S])*?)signingConfig signingConfigs\.debug/,
        '$1signingConfig signingConfigs.release'
      );
      mod.modResults.contents = contents;
    }
    return mod;
  });

  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const proguardPath = path.join(
        mod.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro'
      );
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, 'utf8');
        if (!current.includes(HAKI_PROGUARD_MARKER)) {
          fs.writeFileSync(proguardPath, `${current.trimEnd()}\n${HAKI_PROGUARD_RULES}`, 'utf8');
        }
      }
      return mod;
    },
  ]);

  return config;
}

module.exports = withHakiAndroidReleaseHardening;
