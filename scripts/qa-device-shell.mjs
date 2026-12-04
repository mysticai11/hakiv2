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
const PORT = Number(process.env.HAKI_QA_PORT || 0);
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const PROFILES = [
  { name: 'iphone_390x844', width: 390, height: 844, notch: false, captureAll: true },
  { name: 'android_360x740', width: 360, height: 740, notch: false, captureAll: false },
  { name: 'large_430x932', width: 430, height: 932, notch: false, captureAll: false },
  { name: 'notch_390x844', width: 390, height: 844, notch: true, captureAll: true },
  { name: 'landscape_844x390', width: 844, height: 390, notch: false, captureAll: false },
];

async function assertShellAndNoOverflow(page, label, checkSheet = false) {
  const res = await page.evaluate((shouldCheckSheet) => {
    const shell = document.getElementById('app-shell');
    if (!shell) return { ok: false, reason: 'Missing #app-shell' };
    const sr = shell.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const horizOverflow = document.documentElement.scrollWidth > vw + 1;

    const insetOk = sr.left >= 5 && sr.top >= 5 && sr.right <= vw - 5 && sr.bottom <= vh - 5;
    let sheetOk = true;
    let sheetInfo = null;
    if (shouldCheckSheet) {
      const dialog = document.querySelector('[role="dialog"], [role="alertdialog"]');
      if (dialog) {
        const dr = dialog.getBoundingClientRect();
        sheetOk =
          dr.left >= sr.left - 1 &&
          dr.right <= sr.right + 1 &&
          dr.top >= sr.top - 1 &&
          dr.bottom <= sr.bottom + 1;
        sheetInfo = {
          left: Math.round(dr.left),
          top: Math.round(dr.top),
          right: Math.round(dr.right),
          bottom: Math.round(dr.bottom),
        };
      }
    }

    return {
      ok: insetOk && !horizOverflow && sheetOk,
      insetOk,
      horizOverflow,
      sheetOk,
      shell: {
        left: Math.round(sr.left),
        top: Math.round(sr.top),
        right: Math.round(sr.right),
        bottom: Math.round(sr.bottom),
      },
      vw,
      vh,
      scrollWidth: document.documentElement.scrollWidth,
      sheetInfo,
      cls: Math.round((window.__hakiQaCls || 0) * 10000) / 10000,
    };
  }, checkSheet);

  assert.equal(res.ok, true, `[${label}] Shell/Overflow/Sheet check failed: ${JSON.stringify(res)}`);
  return res;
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

  const report = [];

  try {
    for (const p of PROFILES) {
      const context = await browser.newContext({
        viewport: { width: p.width, height: p.height },
        hasTouch: true,
        isMobile: p.width < p.height,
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
      await page.waitForSelector('h1, h2', { timeout: 12000 });

      if (p.notch) {
        await page.evaluate(() => {
          const r = document.documentElement.style;
          r.setProperty('--safe-area-inset-top', '47px');
          r.setProperty('--safe-area-inset-bottom', '34px');
        });
      }

      // Restore fixture via Welcome -> Settings
      await page.locator('button:has-text("Restore from an existing backup")').click();
      await page.locator('[data-testid="settings-build-stamp"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('input[type="file"][accept*=".json"]').setInputFiles(FIXTURE_PATH);
      await page.waitForFunction(() => document.body.innerText.includes('23 workouts') || document.body.innerText.includes('Arjun'), { timeout: 12000 });

      if (p.captureAll) {
        await assertShellAndNoOverflow(page, `${p.name}:Settings`);
        await page.screenshot({ path: path.join(SHOTS_DIR, `${p.name}-settings.png`) });
      }

      await page.locator('button[aria-label="Back"]').first().click();
      await page.locator('h1:has-text("Today"):visible').waitFor({ state: 'visible', timeout: 8000 });
      await page.waitForTimeout(200);

      const todayCheck = await assertShellAndNoOverflow(page, `${p.name}:Today`);
      await page.screenshot({ path: path.join(SHOTS_DIR, `${p.name}-today.png`) });

      if (p.captureAll) {
        // History -> Stats
        await page.locator('nav button:has-text("History"):visible').last().click();
        await page.locator('h1:has-text("History"):visible').waitFor({ state: 'visible', timeout: 8000 });
        await page.locator('button:has-text("Stats"):visible').first().click();
        await page.waitForTimeout(300);
        await assertShellAndNoOverflow(page, `${p.name}:HistoryStats`);
        await page.screenshot({ path: path.join(SHOTS_DIR, `${p.name}-history-stats.png`) });

        // Return to Today & Profile Sheet
        await page.locator('nav button:has-text("Today"):visible').last().click();
        await page.locator('h1:has-text("Today"):visible').waitFor({ state: 'visible', timeout: 8000 });
        await page.locator('button[aria-label^="Open profile and settings"]:visible').first().click();
        await page.locator('h2:has-text("Profile"):visible').waitFor({ state: 'visible', timeout: 6000 });
        await page.waitForTimeout(220);
        await assertShellAndNoOverflow(page, `${p.name}:ProfileSheet`, true);
        await page.screenshot({ path: path.join(SHOTS_DIR, `${p.name}-profile-sheet.png`) });
        await page.locator('button[aria-label="Close"]:visible').last().click();
        await page.waitForTimeout(220);

        // Workout Logger + Keypad + Finish Sheet + Share Sheet
        const routineBtn = page.locator('button:has-text("Full Body"):visible').first();
        if (await routineBtn.count() > 0) await routineBtn.click();
        else await page.locator('button:has-text("Start "):visible').first().click();
        await page.locator('[data-testid="workout-logger-header"]:visible').waitFor({ state: 'visible', timeout: 8000 });
        const editWeight = page.locator('button[aria-label^="Edit weight for set 1"]:visible').first();
        await editWeight.waitFor({ state: 'visible', timeout: 8000 });
        await editWeight.click();
        await page.waitForTimeout(180);
        await assertShellAndNoOverflow(page, `${p.name}:LoggerKeypad`);
        await page.screenshot({ path: path.join(SHOTS_DIR, `${p.name}-logger-keypad.png`) });

        await page.locator('button:has-text("Log set 1")').last().click();
        await page.waitForTimeout(180);
        await page.locator('button[aria-label="Finish workout"]:visible').first().click();
        await page.locator('button:has-text("Save workout"):visible').waitFor({ state: 'visible', timeout: 6000 });
        await page.waitForTimeout(220);
        await assertShellAndNoOverflow(page, `${p.name}:FinishSheet`, true);
        await page.screenshot({ path: path.join(SHOTS_DIR, `${p.name}-finish-sheet.png`) });

        await page.locator('button:has-text("Save workout"):visible').first().click();
        await page.locator('h2:has-text("Session Complete"):visible').waitFor({ state: 'visible', timeout: 8000 });
        await page.locator('button:has-text("Share Graphic"):visible').first().click();
        await page.locator('h2:has-text("Share summary"):visible').waitFor({ state: 'visible', timeout: 8000 });
        await page.waitForTimeout(350);
        await assertShellAndNoOverflow(page, `${p.name}:ShareSheet`, true);
        await page.screenshot({ path: path.join(SHOTS_DIR, `${p.name}-share-sheet.png`) });
      }

      assert.equal(consoleErrors.length, 0, `[${p.name}] Console errors: ${consoleErrors.join('; ')}`);
      assert.equal(pageErrors.length, 0, `[${p.name}] Page errors: ${pageErrors.join('; ')}`);

      report.push({
        profile: p.name,
        viewport: `${p.width}x${p.height}`,
        notchSimulated: p.notch,
        shellRect: todayCheck.shell,
        scrollWidth: todayCheck.scrollWidth,
        cls: todayCheck.cls,
        consoleErrors: consoleErrors.length,
        pageErrors: pageErrors.length,
      });

      await context.close();
    }

    console.log(JSON.stringify({ ok: true, screenshotsDir: SHOTS_DIR, report }, null, 2));
  } finally {
    await browser.close().catch(() => {});
    server.httpServer.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
