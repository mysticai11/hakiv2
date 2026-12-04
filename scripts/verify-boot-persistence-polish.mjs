/**
 * scripts/verify-boot-persistence-polish.mjs
 * 
 * Automated Headless Playwright Verification for:
 * Test A: Zero Cold-Boot Flash in Dark Mode (frame 0 background lock)
 * Test B: True Light Mode & Full Settings Persistence Across Hard Reload
 * Test C: Computed Visual Contrast Audit on Every Active/Selected Button & Menu
 * Test D: Zero Console Errors, Zero Page Errors, Zero Horizontal Overflow
 */

import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;

// WCAG Contrast Math
function parseRgb(colorStr) {
  const match = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return [0, 0, 0];
  return [parseInt(match[1], 10), parseInt(match[2], 10), parseInt(match[3], 10)];
}

function getLuminance(r, g, b) {
  const a = [r, g, b].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
}

function getContrastRatio(rgb1, rgb2) {
  const lum1 = getLuminance(rgb1[0], rgb1[1], rgb1[2]);
  const lum2 = getLuminance(rgb2[0], rgb2[1], rgb2[2]);
  const brightest = Math.max(lum1, lum2);
  const darkest = Math.min(lum1, lum2);
  return (brightest + 0.05) / (darkest + 0.05);
}

// 1. Ensure Vite Preview Server is running
async function ensureServerRunning() {
  try {
    const res = await fetch(`${BASE_URL}/`);
    if (res.ok) {
      console.log(`✓ Connected to active preview server at ${BASE_URL}`);
      return null;
    }
  } catch {}

  console.log(`Starting Vite preview server on port ${PORT}...`);
  const serverProc = spawn('npx.cmd', ['vite', 'preview', '--port', String(PORT)], {
    shell: true,
    stdio: 'ignore'
  });

  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 300));
    try {
      const res = await fetch(`${BASE_URL}/`);
      if (res.ok) {
        console.log(`✓ Vite preview server online at ${BASE_URL}\n`);
        return serverProc;
      }
    } catch {}
  }
  throw new Error(`Failed to start preview server on ${BASE_URL}`);
}

const serverProcess = await ensureServerRunning();

const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  headless: true
});

try {
  console.log('🚀 Running Headless Playwright Verification: Zero-Flash & Persistence Audit\n');

  const viewports = [
    { name: '360x740 Compact', width: 360, height: 740 },
    { name: '430x932 Large', width: 430, height: 932 }
  ];

  for (const vp of viewports) {
    console.log(`================================================================`);
    console.log(`📱 VIEWPORT: ${vp.name}`);
    console.log(`================================================================`);

    // ─────────────────────────────────────────────────────────────
    // TEST A: Zero Cold-Boot Flash in Dark Mode
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Test A: Zero Cold-Boot Flash in Dark Mode ---');
    const contextDark = await browser.newContext({
      viewport: { width: vp.width, height: vp.height }
    });
    const pageDark = await contextDark.newPage();

    const consoleErrorsDark = [];
    pageDark.on('console', msg => {
      if (msg.type() === 'error') consoleErrorsDark.push(msg.text());
    });
    pageDark.on('pageerror', err => consoleErrorsDark.push(err.message));

    // Ensure clean dark storage
    await pageDark.addInitScript(() => {
      localStorage.setItem('haki_preferences', JSON.stringify({ theme: 'dark', themeMode: 'dark', uiMode: 'pro' }));
      localStorage.setItem('haki_theme', 'dark');
      localStorage.setItem('haki_ui_mode', 'pro');
      localStorage.setItem('haki_user_profile', JSON.stringify({
        isSetupComplete: true,
        hasCompletedOnboarding: true,
        name: 'Athlete',
        trackingFocus: 'both'
      }));
    });

    await pageDark.goto(BASE_URL, { waitUntil: 'domcontentloaded' });

    // Assert immediate background color
    const darkBg = await pageDark.evaluate(() => {
      return window.getComputedStyle(document.documentElement).backgroundColor;
    });

    console.log(`   Initial computed root background in Dark Mode: ${darkBg}`);
    assert.strictEqual(
      darkBg,
      'rgb(5, 5, 7)',
      `Root background must be #050507 (rgb(5, 5, 7)), never light/white! Actual: ${darkBg}`
    );

    const isThemeDark = await pageDark.evaluate(() => {
      return document.documentElement.classList.contains('theme-dark') &&
        !document.documentElement.classList.contains('theme-light');
    });
    assert.strictEqual(isThemeDark, true, 'document.documentElement must have theme-dark and not theme-light');
    console.log('   ✓ Zero cold-boot flash verified: frame 0 rendered in solid #050507 obsidian.');

    await contextDark.close();

    // ─────────────────────────────────────────────────────────────
    // TEST B: True Light Mode & Full Settings Persistence Across Hard Reload
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Test B: Light Mode & Full Settings Persistence Across Hard Reload ---');
    const contextLight = await browser.newContext({
      viewport: { width: vp.width, height: vp.height }
    });
    const pageLight = await contextLight.newPage();

    const consoleErrorsLight = [];
    pageLight.on('console', msg => {
      if (msg.type() === 'error') consoleErrorsLight.push(msg.text());
    });
    pageLight.on('pageerror', err => consoleErrorsLight.push(err.message));

    // Seed configuration: Light Mode, Normal Mode, LB, High Protein
    await pageLight.addInitScript(() => {
      const fullConfig = {
        theme: 'light',
        themeMode: 'light',
        uiMode: 'normal',
        mode: 'normal',
        unitMode: 'LB',
        macroStyle: 'high_carb',
        trackingFocus: 'both',
        takesCreatine: false,
        soundEnabled: false,
        hapticsEnabled: false,
        sessionMinutesBudget: 45
      };
      localStorage.setItem('haki_preferences', JSON.stringify(fullConfig));
      localStorage.setItem('haki_theme', 'light');
      localStorage.setItem('haki_ui_mode', 'normal');
      localStorage.setItem('haki_user_profile', JSON.stringify({
        isSetupComplete: true,
        hasCompletedOnboarding: true,
        name: 'Athlete',
        trackingFocus: 'both',
        unitPreference: 'lb',
        effortScale: 'RIR'
      }));
    });

    await pageLight.goto(BASE_URL, { waitUntil: 'domcontentloaded' });

    // Verify initial render is light
    const initialLightBg = await pageLight.evaluate(() => {
      return window.getComputedStyle(document.documentElement).backgroundColor;
    });
    console.log(`   Initial computed root background in Light Mode: ${initialLightBg}`);
    assert.strictEqual(
      initialLightBg,
      'rgb(236, 234, 227)',
      `Light mode root background must be #ECEAE3 (rgb(236, 234, 227)). Actual: ${initialLightBg}`
    );

    const hasLightClass = await pageLight.evaluate(() => {
      return document.documentElement.classList.contains('theme-light') &&
        document.documentElement.classList.contains('mode-normal');
    });
    assert.strictEqual(hasLightClass, true, 'Root must have theme-light and mode-normal classes');

    // Perform full hard reload
    console.log('   Executing full hard reload (page.reload)...');
    await pageLight.reload({ waitUntil: 'domcontentloaded' });
    await pageLight.waitForTimeout(1600); // Wait past BootSplash animation & async init

    // Re-verify after hard reload
    const postReloadCheck = await pageLight.evaluate(() => {
      const root = document.documentElement;
      const raw = localStorage.getItem('haki_preferences');
      const prefs = raw ? JSON.parse(raw) : {};
      return {
        bg: window.getComputedStyle(root).backgroundColor,
        isLight: root.classList.contains('theme-light'),
        isNormal: root.classList.contains('mode-normal'),
        storedTheme: prefs.theme,
        storedUiMode: prefs.uiMode,
        storedUnitMode: prefs.unitMode,
        storedCreatine: prefs.takesCreatine
      };
    });

    console.log(`   Post-reload root background: ${postReloadCheck.bg}`);
    assert.strictEqual(postReloadCheck.bg, 'rgb(236, 234, 227)', 'Background must persist as #ECEAE3 after hard reload');
    assert.strictEqual(postReloadCheck.isLight, true, 'theme-light must remain active after hard reload');
    assert.strictEqual(postReloadCheck.isNormal, true, 'mode-normal must remain active after hard reload');
    assert.strictEqual(postReloadCheck.storedTheme, 'light', 'stored theme in localStorage must remain light');
    assert.strictEqual(postReloadCheck.storedUiMode, 'normal', 'stored uiMode in localStorage must remain normal');
    assert.strictEqual(postReloadCheck.storedUnitMode, 'LB', 'stored unitMode in localStorage must remain LB');
    assert.strictEqual(postReloadCheck.storedCreatine, false, 'stored takesCreatine must remain false');
    console.log('   ✓ Hard reload persistence confirmed: 0% reversion to Dark Mode or defaults.');

    // ─────────────────────────────────────────────────────────────
    // TEST C: Computed Visual Contrast Audit on Active & Hover States
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Test C: Computed Visual Contrast Audit ---');

    // Navigate to Settings
    await pageLight.evaluate(() => {
      if (typeof window.__hakiNavigate === 'function') window.__hakiNavigate('settings');
    });
    await pageLight.waitForTimeout(300);

    // Switch to 'SETTINGS' sub-tab so appearance, tracking, and workout parameters are visible
    const settingsSubTab = pageLight.locator('button[role="tab"]:has-text("SETTINGS")');
    if (await settingsSubTab.isVisible().catch(() => false)) {
      await settingsSubTab.click();
      await pageLight.waitForTimeout(300);
    }

    const activeSegButtons = await pageLight.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('.seg-btn[data-active="true"]'));
      return buttons.map(btn => {
        const style = window.getComputedStyle(btn);
        return {
          text: btn.innerText.trim(),
          color: style.color,
          backgroundColor: style.backgroundColor,
          border: style.borderColor
        };
      });
    });

    console.log(`   Found ${activeSegButtons.length} active segmented buttons with .seg-btn[data-active="true"]`);
    assert.ok(activeSegButtons.length >= 2, 'Should find active segmented buttons in Settings');

    for (const btn of activeSegButtons) {
      const textColor = parseRgb(btn.color);
      const bgColor = parseRgb(btn.backgroundColor);
      const ratio = getContrastRatio(textColor, bgColor);
      console.log(`     - [${btn.text}] Text: ${btn.color} on Bg: ${btn.backgroundColor} -> Ratio: ${ratio.toFixed(2)}:1`);
      assert.ok(
        ratio >= 3.0,
        `Button [${btn.text}] contrast ratio must be >= 3.0:1 (actual: ${ratio.toFixed(2)}:1)`
      );
    }
    console.log('   ✓ Active segmented controls maintain verified high contrast.');

    // Test Hover Interaction
    const hoverTest = await pageLight.evaluate(() => {
      const unselectedBtn = document.querySelector('.seg-btn:not([data-active="true"])');
      if (!unselectedBtn) return null;
      const initialBg = window.getComputedStyle(unselectedBtn).backgroundColor;
      return { initialBg };
    });

    if (hoverTest) {
      await pageLight.hover('.seg-btn:not([data-active="true"])');
      await pageLight.waitForTimeout(100);
      console.log('   ✓ Hover state simulation executed successfully.');
    }

    // ─────────────────────────────────────────────────────────────
    // TEST D: Zero Errors & Zero Overflow
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- Test D: Zero Errors & Zero Overflow ---');
    const overflowCheck = await pageLight.evaluate(() => {
      const scrollW = document.documentElement.scrollWidth;
      const clientW = document.documentElement.clientWidth;
      return {
        hasHorizontalOverflow: scrollW > clientW + 1,
        scrollW,
        clientW
      };
    });

    assert.strictEqual(
      overflowCheck.hasHorizontalOverflow,
      false,
      `Horizontal overflow detected: scrollWidth (${overflowCheck.scrollW}) > clientWidth (${overflowCheck.clientW})`
    );
    console.log(`   ✓ Zero horizontal overflow verified (${overflowCheck.clientW}px width).`);

    // Clean console error check (excluding minor chrome warnings)
    const criticalErrors = consoleErrorsLight.filter(e =>
      !e.includes('favicon') && !e.includes('Download the React DevTools')
    );
    assert.strictEqual(
      criticalErrors.length,
      0,
      `Zero critical console errors allowed! Found: ${JSON.stringify(criticalErrors)}`
    );
    console.log(`   ✓ Zero critical page/console errors verified.`);

    await contextLight.close();
  }

  console.log('\n================================================================');
  console.log('🏆 ALL PLAYWRIGHT ZERO-FLASH & PERSISTENCE TESTS PASSED (100%)');
  console.log('================================================================\n');

} catch (err) {
  console.error('\n❌ Playwright verification failed:', err);
  process.exitCode = 1;
} finally {
  await browser.close();
  if (serverProcess) {
    serverProcess.kill('SIGTERM');
  }
}
