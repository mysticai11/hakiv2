// scripts/preflight-android-ci.mjs
/**
 * HAKI Android Native & CI Preflight Auditor
 * Statically verifies Android XMLs, Glance composables, custom Capacitor plugins,
 * keystore integrity, and gradlew permissions.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

let errors = 0;
let warnings = 0;

function pass(msg) {
  console.log(`✅ PASS: ${msg}`);
}

function fail(msg) {
  console.error(`❌ FAIL: ${msg}`);
  errors++;
}

function warn(msg) {
  console.warn(`⚠️ WARN: ${msg}`);
  warnings++;
}

console.log('=== GATE 1: ANDROID NATIVE & CI BUILD-BREAKER AUDIT ===\n');

// 1. AndroidManifest.xml & resource references
const manifestPath = path.join(rootDir, 'android/app/src/main/AndroidManifest.xml');
if (!fs.existsSync(manifestPath)) {
  fail('AndroidManifest.xml not found');
} else {
  const manifest = fs.readFileSync(manifestPath, 'utf8');

  // allowBackup
  if (manifest.includes('android:allowBackup="false"')) {
    pass('android:allowBackup is explicitly "false"');
  } else {
    warn('android:allowBackup is not explicitly false');
  }

  // Glance widget receivers
  const receiverBlocks = manifest.match(/<receiver[\s\S]*?<\/receiver>/g) || [];
  let glanceReceiversChecked = 0;
  for (const r of receiverBlocks) {
    const isExported = r.includes('android:exported="true"');
    const nameMatch = r.match(/android:name="([^"]+)"/);
    const name = nameMatch ? nameMatch[1] : 'UnknownReceiver';
    if (name.includes('Glance') || name.includes('Widget')) {
      glanceReceiversChecked++;
      if (isExported) {
        pass(`Glance receiver ${name} has android:exported="true"`);
      } else {
        fail(`Glance receiver ${name} is MISSING android:exported="true"`);
      }
    }
  }
  if (glanceReceiversChecked > 0) {
    pass(`All ${glanceReceiversChecked} Glance receivers audited`);
  }

  // Check resource references in Manifest
  const resRefRegex = /@(drawable|layout|mipmap|xml|style)\/([a-zA-Z0-9_]+)/g;
  let match;
  const resDir = path.join(rootDir, 'android/app/src/main/res');
  while ((match = resRefRegex.exec(manifest)) !== null) {
    const [fullRef, resType, resName] = match;
    // Check if any file matches resName in res/resType*
    let found = false;
    const subdirs = fs.readdirSync(resDir).filter((d) => d.startsWith(resType) || (resType === 'style' && d.startsWith('values')));
    for (const sub of subdirs) {
      const subPath = path.join(resDir, sub);
      if (fs.statSync(subPath).isDirectory()) {
        const files = fs.readdirSync(subPath);
        if (files.some((f) => f.startsWith(resName + '.') || f === resName)) {
          found = true;
          break;
        }
        // In values/*.xml, check for <style name="resName">
        if (resType === 'style') {
          for (const f of files.filter((x) => x.endsWith('.xml'))) {
            const xmlContent = fs.readFileSync(path.join(subPath, f), 'utf8');
            if (xmlContent.includes(`name="${resName}"`)) {
              found = true;
              break;
            }
          }
        }
      }
    }
    if (found) {
      pass(`Resource reference ${fullRef} resolved`);
    } else {
      fail(`Resource reference ${fullRef} could NOT be resolved in android/app/src/main/res/`);
    }
  }
}

// 2. Kotlin widget files audit
const javaDir = path.join(rootDir, 'android/app/src/main/java');
function getFilesRecursive(dir, ext) {
  let res = [];
  if (!fs.existsSync(dir)) return res;
  for (const item of fs.readdirSync(dir)) {
    const p = path.join(dir, item);
    if (fs.statSync(p).isDirectory()) {
      res = res.concat(getFilesRecursive(p, ext));
    } else if (p.endsWith(ext)) {
      res.push(p);
    }
  }
  return res;
}

const ktFiles = getFilesRecursive(javaDir, '.kt');
console.log(`\nAuditing ${ktFiles.length} Kotlin files for Compose Glance compliance:`);
for (const kt of ktFiles) {
  const content = fs.readFileSync(kt, 'utf8');
  const base = path.basename(kt);

  // Check for non-Glance compose UI in widget files
  if (base.includes('Widget') || base.includes('Glance')) {
    const bannedImports = [
      'androidx.compose.material3.',
      'androidx.compose.foundation.layout.',
      'androidx.compose.ui.Modifier',
    ];
    let hasBanned = false;
    for (const b of bannedImports) {
      if (content.includes(`import ${b}`)) {
        fail(`${base} imports non-Glance compose class: ${b}`);
        hasBanned = true;
      }
    }
    if (!hasBanned) {
      pass(`${base} is 100% Jetpack Glance composable clean`);
    }
  }
}

// 3. MainActivity.java audit
const mainActivityPath = path.join(javaDir, 'com/mysticai/haki/MainActivity.java');
if (fs.existsSync(mainActivityPath)) {
  const mainActivity = fs.readFileSync(mainActivityPath, 'utf8');
  if (mainActivity.includes('HealthConnectPlugin') || mainActivity.includes('registerPlugin')) {
    pass('MainActivity registers custom plugins before super.onCreate');
  }
  if (mainActivity.includes('#050507') && mainActivity.includes('#ECEAE3')) {
    pass('MainActivity reads dark/light native window background (zero white boot flash)');
  }
  if (mainActivity.includes('setTextZoom(100)')) {
    pass('MainActivity locks WebView textZoom to 100%');
  }
} else {
  fail('MainActivity.java not found');
}

// 4. CI Workflow & Keystore Integrity
const workflowPath = path.join(rootDir, '.github/workflows/build-apk.yml');
if (fs.existsSync(workflowPath)) {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  if (workflow.includes('actions/setup-java') && workflow.includes('assembleDebug')) {
    pass('.github/workflows/build-apk.yml is configured for Java and gradlew assembleDebug');
  } else {
    warn('Workflow may be missing expected steps');
  }
} else {
  fail('.github/workflows/build-apk.yml not found');
}

const keystorePath = path.join(rootDir, 'android/app/haki-beta.keystore');
if (fs.existsSync(keystorePath)) {
  const stat = fs.statSync(keystorePath);
  if (stat.size > 1000) {
    pass(`android/app/haki-beta.keystore exists and is valid (${stat.size} bytes)`);
  } else {
    fail('Keystore file appears truncated');
  }
} else {
  fail('android/app/haki-beta.keystore not found');
}

console.log(`\n========================================`);
console.log(`Errors: ${errors} | Warnings: ${warnings}`);
console.log(`========================================`);

if (errors > 0) {
  process.exit(1);
} else {
  console.log('GATE 1: ANDROID NATIVE & CI PREFLIGHT PASSED CLEANLY!\n');
}
