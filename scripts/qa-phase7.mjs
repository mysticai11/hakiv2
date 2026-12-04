import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(import.meta.dirname, '..');
const FIXTURE_PATH = path.join(ROOT, 'fixtures', 'haki-demo.json');
const SHOTS_DIR = path.join(ROOT, 'docs', 'screenshots');
const PORT = Number(process.env.HAKI_PHASE7_PORT || 0);
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

function relLum(rgb) {
  const toLin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLin(rgb[0]) + 0.7152 * toLin(rgb[1]) + 0.0722 * toLin(rgb[2]);
}

function contrastRatio(rgbA, rgbB) {
  const l1 = relLum(rgbA);
  const l2 = relLum(rgbB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

async function auditThemeContrast(page, label) {
  const colors = await page.evaluate(() => {
    const resolveCssColor = (expr) => {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 1;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#000000';
      ctx.fillStyle = expr;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2]];
    };
    const cs = getComputedStyle(document.documentElement);
    const getVar = (name) => cs.getPropertyValue(name).trim();
    return {
      s0: resolveCssColor(getVar('--s0')),
      s1: resolveCssColor(getVar('--s1')),
      s2: resolveCssColor(getVar('--s2')),
      s3: resolveCssColor(getVar('--s3')),
      text1: resolveCssColor(getVar('--text-primary')),
      text2: resolveCssColor(getVar('--text-secondary')),
      text3: resolveCssColor(getVar('--text-tertiary')),
      primary: resolveCssColor(getVar('--primary')),
      primaryInk: resolveCssColor(getVar('--primary-ink')),
      ember: resolveCssColor(getVar('--ember')),
    };
  });

  const checks = {
    text1_on_s1: contrastRatio(colors.text1, colors.s1),
    text1_on_s2: contrastRatio(colors.text1, colors.s2),
    text2_on_s1: contrastRatio(colors.text2, colors.s1),
    text2_on_s2: contrastRatio(colors.text2, colors.s2),
    text3_on_s1: contrastRatio(colors.text3, colors.s1),
    text3_on_s2: contrastRatio(colors.text3, colors.s2),
    primaryInk_on_primary: contrastRatio(colors.primaryInk, colors.primary),
    ember_on_s1: contrastRatio(colors.ember, colors.s1),
    ember_on_s2: contrastRatio(colors.ember, colors.s2),
  };

  for (const [pair, ratio] of Object.entries(checks)) {
    assert.ok(ratio >= 4.5, `[${label}] WCAG AA contrast failed for ${pair}: ${ratio}:1 < 4.5:1 (${JSON.stringify(colors)})`);
  }
  return { colors, checks };
}

async function assertScreenClean(page, label) {
  const info = await page.evaluate(() => {
    const shell = document.getElementById('app-shell');
    const sr = shell ? shell.getBoundingClientRect() : null;
    const vw = window.innerWidth;
    const horizOverflow = document.documentElement.scrollWidth > vw + 1;
    const linearGradients = document.querySelectorAll('svg linearGradient, svg radialGradient').length;
    const infiniteEls = [];
    for (const el of document.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.animationIterationCount === 'infinite' && cs.animationName !== 'none') {
        infiniteEls.push(`${el.tagName}.${el.className}`);
      }
    }
    return {
      hasShell: Boolean(shell),
      shellWidth: sr ? Math.round(sr.width) : 0,
      horizOverflow,
      scrollWidth: document.documentElement.scrollWidth,
      vw,
      linearGradients,
      infiniteAnimations: infiniteEls.length,
      infiniteEls,
      cls: Math.round((window.__hakiQaCls || 0) * 10000) / 10000,
    };
  });

  assert.equal(info.hasShell, true, `[${label}] Missing #app-shell`);
  assert.equal(info.horizOverflow, false, `[${label}] Horizontal overflow: ${info.scrollWidth} > ${info.vw}`);
  assert.equal(info.linearGradients, 0, `[${label}] Unexpected SVG gradients in DOM: ${info.linearGradients}`);
  assert.equal(info.infiniteAnimations, 0, `[${label}] Unexpected looping animations: ${info.infiniteEls.join(', ')}`);
  return info;
}

async function run() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const server = await preview({
    root: ROOT,
    logLevel: 'silent',
    preview: {
      host: '127.0.0.1',
      port: PORT,
    },
  });
  const baseUrl = server.resolvedUrls?.local?.[0] || `http://127.0.0.1:${server.httpServer.address()?.port}`;

  const launchOpts = { headless: true, args: ['--no-sandbox', '--disable-gpu'] };
  if (fs.existsSync(CHROME_PATH)) launchOpts.executablePath = CHROME_PATH;
  const browser = await chromium.launch(launchOpts);

  const screenshots = [];
  const screenChecks = {};

  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      window.__hakiQaCls = 0;
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (!e.hadRecentInput) window.__hakiQaCls += e.value;
          }
        }).observe({ type: 'layout-shift', buffered: true });
      } catch {}
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.locator('h2:has-text("Welcome to HAKI")').waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(260);
    screenChecks.welcome = await assertScreenClean(page, 'WelcomeSetup');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-welcome-dark.png') });
    screenshots.push('phase7-welcome-dark.png');

    // Audit Dark Theme Contrast
    const darkContrast = await auditThemeContrast(page, 'dark');

    // Restore demo fixture through Settings
    await page.locator('button:has-text("Restore from an existing backup")').click();
    await page.locator('[data-testid="settings-build-stamp"]').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('input[type="file"][accept*=".json"]').setInputFiles(FIXTURE_PATH);
    await page.waitForFunction(() => document.body.innerText.includes('23 workouts') || document.body.innerText.includes('Arjun'), { timeout: 12000 });
    await page.waitForTimeout(220);
    screenChecks.settings = await assertScreenClean(page, 'Settings');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-settings-dark.png') });
    screenshots.push('phase7-settings-dark.png');

    // Back to Today (Dark)
    await page.locator('button[aria-label="Back"]').first().click();
    await page.locator('h1:has-text("Today"):visible').waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(280);
    screenChecks.todayDark = await assertScreenClean(page, 'TodayDark');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-today-dark.png') });
    screenshots.push('phase7-today-dark.png');

    // Train Idle
    await page.locator('nav button:has-text("Train"):visible').last().click();
    await page.locator('h1:has-text("Train"):visible').waitFor({ state: 'visible', timeout: 8000 });
    await page.locator('button:has-text("Start"):visible, button:has-text("Continue"):visible').first().waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(240);
    screenChecks.trainIdle = await assertScreenClean(page, 'TrainIdle');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-train-idle-dark.png') });
    screenshots.push('phase7-train-idle-dark.png');

    // History Workouts / Calendar / Stats
    await page.locator('nav button:has-text("History"):visible').last().click();
    await page.locator('h1:has-text("History"):visible').waitFor({ state: 'visible', timeout: 8000 });
    await page.locator('input[placeholder*="Search workout"]:visible').waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(260);
    screenChecks.historyWorkouts = await assertScreenClean(page, 'HistoryWorkouts');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-history-workouts-dark.png') });
    screenshots.push('phase7-history-workouts-dark.png');

    await page.locator('button:has-text("Calendar"):visible').first().click();
    await page.waitForTimeout(260);
    screenChecks.historyCalendar = await assertScreenClean(page, 'HistoryCalendar');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-history-calendar-dark.png') });
    screenshots.push('phase7-history-calendar-dark.png');

    await page.locator('button:has-text("Stats"):visible').first().click();
    await page.waitForTimeout(360);
    screenChecks.historyStats = await assertScreenClean(page, 'HistoryStats');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-history-stats-dark.png') });
    screenshots.push('phase7-history-stats-dark.png');

    // Body Weight & Muscles
    await page.locator('nav button:has-text("Today"):visible').last().click();
    await page.locator('h1:has-text("Today"):visible').waitFor({ state: 'visible', timeout: 8000 });
    await page.locator('button[aria-label="Open Body tracker"]:visible').first().click();
    await page.locator('h1:has-text("Body"):visible').waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(300);
    screenChecks.bodyWeight = await assertScreenClean(page, 'BodyWeight');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-body-weight-dark.png') });
    screenshots.push('phase7-body-weight-dark.png');

    await page.locator('button:has-text("Muscles"):visible').first().click();
    await page.waitForTimeout(380);
    screenChecks.bodyMuscles = await assertScreenClean(page, 'BodyMuscles');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-body-muscles-dark.png') });
    screenshots.push('phase7-body-muscles-dark.png');

    // Back to Today -> Start Active Workout -> Logger + Keypad -> Finish -> Share Cards (4:5 & 9:16)
    await page.locator('button[aria-label="Back"]').first().click();
    await page.locator('h1:has-text("Today"):visible').waitFor({ state: 'visible', timeout: 8000 });
    await page.locator('button:has-text("Start "):visible').first().click();
    await page.locator('[data-testid="workout-logger-header"]:visible').waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(260);
    screenChecks.loggerActive = await assertScreenClean(page, 'LoggerActive');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-logger-active-dark.png') });
    screenshots.push('phase7-logger-active-dark.png');

    await page.locator('button:has-text("Add exercise"):visible').first().click();
    await page.locator('h2:has-text("Add exercise"):visible').waitFor({ state: 'visible', timeout: 6000 });
    await page.waitForTimeout(240);
    screenChecks.addExerciseSheet = await assertScreenClean(page, 'AddExerciseSheet');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-add-exercise-dark.png') });
    screenshots.push('phase7-add-exercise-dark.png');
    await page.locator('button[aria-label="Close"]:visible').last().click();
    await page.waitForTimeout(220);

    await page.locator('button[aria-label^="Edit weight for set 1"]:visible').first().click();
    await page.waitForTimeout(200);
    screenChecks.loggerKeypad = await assertScreenClean(page, 'LoggerKeypad');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-logger-keypad-dark.png') });
    screenshots.push('phase7-logger-keypad-dark.png');

    await page.locator('button:has-text("Log set 1")').last().click();
    await page.waitForTimeout(220);
    await page.locator('button[aria-label="Finish workout"]:visible').first().click();
    await page.locator('button:has-text("Save workout"):visible').waitFor({ state: 'visible', timeout: 6000 });
    await page.locator('button:has-text("Save workout"):visible').first().click();
    await page.locator('h2:has-text("Session Complete"):visible').waitFor({ state: 'visible', timeout: 8000 });
    await page.locator('button:has-text("Share Graphic"):visible').first().click();
    await page.locator('h2:has-text("Share summary"):visible').waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(380);
    screenChecks.share4x5 = await assertScreenClean(page, 'Share4x5');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-share-4x5-dark.png') });
    screenshots.push('phase7-share-4x5-dark.png');

    const storyBtn = page.locator('button:has-text("9:16")').first();
    if (await storyBtn.count() > 0) {
      await storyBtn.click();
      await page.waitForTimeout(380);
      screenChecks.share9x16 = await assertScreenClean(page, 'Share9x16');
      await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-share-9x16-dark.png') });
      screenshots.push('phase7-share-9x16-dark.png');
    }

    await page.locator('button[aria-label="Close"]:visible').last().click();
    await page.waitForTimeout(200);

    // Switch to Light Theme & verify AA contrast + Today/History screenshots
    await page.locator('button[aria-label^="Open profile and settings"]:visible').first().click();
    await page.locator('button[aria-label="Open Settings"]:visible').first().click();
    await page.locator('button:has-text("Light"):visible').first().click();
    await page.waitForTimeout(200);
    const lightContrast = await auditThemeContrast(page, 'light');

    await page.locator('button[aria-label="Back"]').first().click();
    await page.locator('h1:has-text("Today"):visible').waitFor({ state: 'visible', timeout: 8000 });
    await page.evaluate(() => {
      document.querySelectorAll('.scroll-area').forEach((el) => { el.scrollTop = 0; });
    });
    await page.waitForTimeout(260);
    screenChecks.todayLight = await assertScreenClean(page, 'TodayLight');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-today-light.png') });
    screenshots.push('phase7-today-light.png');

    await page.locator('nav button:has-text("History"):visible').last().click();
    await page.locator('h1:has-text("History"):visible').waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(260);
    screenChecks.historyLight = await assertScreenClean(page, 'HistoryLight');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'phase7-history-workouts-light.png') });
    screenshots.push('phase7-history-workouts-light.png');

    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);
    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join('; ')}`);

    console.log(JSON.stringify({
      ok: true,
      darkContrast: darkContrast.checks,
      lightContrast: lightContrast.checks,
      darkColors: darkContrast.colors,
      lightColors: lightContrast.colors,
      screenshots,
      totalCls: screenChecks.historyLight.cls,
      screenChecks,
    }, null, 2));

    await context.close();
  } finally {
    await browser.close().catch(() => {});
    server.httpServer.close();
  }
}

run().catch((err) => {
  console.error('PHASE 7 QA FAILED:', err);
  process.exit(1);
});
