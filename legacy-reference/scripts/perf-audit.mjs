import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(import.meta.dirname, '..');
const FIXTURE_PATH = path.join(ROOT, 'fixtures', 'haki-demo.json');
const PORT = Number(process.env.HAKI_PERF_PORT || 4180);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

function summarizeDist() {
  const distDir = path.join(ROOT, 'dist');
  const assetsDir = path.join(distDir, 'assets');
  let jsBytes = 0;
  let cssBytes = 0;
  let totalBytes = 0;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else {
        const sz = fs.statSync(full).size;
        totalBytes += sz;
        if (entry.name.endsWith('.js')) jsBytes += sz;
        if (entry.name.endsWith('.css')) cssBytes += sz;
      }
    }
  };
  if (fs.existsSync(distDir)) walk(distDir);
  return {
    totalKB: Math.round((totalBytes / 1024) * 10) / 10,
    jsKB: Math.round((jsBytes / 1024) * 10) / 10,
    cssKB: Math.round((cssBytes / 1024) * 10) / 10,
    assetFiles: fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir).length : 0,
  };
}

async function measureAction(page, label, fn) {
  await page.evaluate(() => {
    window.__hakiPerfMarks = {
      longTasks: [],
      cls: 0,
    };
  });
  const t0 = await page.evaluate(() => performance.now());
  await fn();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const result = await page.evaluate((start) => {
    const end = performance.now();
    return {
      elapsedMs: Math.round((end - start) * 10) / 10,
      longTasks: (window.__hakiStepLongTasks || []).slice(),
      cls: Math.round((window.__hakiStepCls || 0) * 10000) / 10000,
    };
  }, t0);
  await page.evaluate(() => {
    window.__hakiStepLongTasks = [];
    window.__hakiStepCls = 0;
  });
  return { label, ...result };
}

async function run() {
  const distSummary = summarizeDist();
  const server = await preview({
    root: ROOT,
    logLevel: 'silent',
    preview: {
      host: '127.0.0.1',
      port: PORT,
      strictPort: true,
    },
  });

  const launchOpts = { headless: true, args: ['--no-sandbox', '--disable-gpu'] };
  if (fs.existsSync(CHROME_PATH)) launchOpts.executablePath = CHROME_PATH;
  const browser = await chromium.launch(launchOpts);

  const consoleErrors = [];
  const pageErrors = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      window.__hakiBootLongTasks = [];
      window.__hakiStepLongTasks = [];
      window.__hakiTotalCls = 0;
      window.__hakiStepCls = 0;
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            const entry = {
              duration: Math.round(e.duration * 10) / 10,
              startTime: Math.round(e.startTime * 10) / 10,
            };
            window.__hakiBootLongTasks.push(entry);
            window.__hakiStepLongTasks.push(entry);
          }
        }).observe({ type: 'longtask', buffered: true });
      } catch {}
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (!e.hadRecentInput) {
              window.__hakiTotalCls += e.value;
              window.__hakiStepCls += e.value;
            }
          }
        }).observe({ type: 'layout-shift', buffered: true });
      } catch {}
    });

    const client = await context.newCDPSession(page);
    await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    const navStart = Date.now();
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('h1, h2', { timeout: 15000 });
    await page.waitForTimeout(300);

    const bootMetrics = await page.evaluate(() => {
      const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0;
      const fp = performance.getEntriesByName('first-paint')[0]?.startTime || 0;
      return {
        fpMs: Math.round(fp),
        fcpMs: Math.round(fcp),
        totalCls: Math.round((window.__hakiTotalCls || 0) * 10000) / 10000,
        bootLongTasksCount: (window.__hakiBootLongTasks || []).length,
        bootLongTasksMaxMs: Math.max(0, ...(window.__hakiBootLongTasks || []).map((t) => t.duration)),
      };
    });

    // Restore demo fixture via onboarding -> settings -> file input
    await page.locator('button:has-text("Restore from an existing backup")').click();
    await page.locator('[data-testid="settings-build-stamp"]').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('input[type="file"][accept*=".json"]').setInputFiles(FIXTURE_PATH);
    await page.waitForFunction(() => document.body.innerText.includes('23 workouts') || document.body.innerText.includes('Arjun'), { timeout: 12000 });
    await page.locator('button[aria-label="Back"]').first().click();
    await page.waitForSelector('h1:has-text("Today")', { timeout: 8000 });
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__hakiStepLongTasks = [];
      window.__hakiStepCls = 0;
    });

    const steps = [];

    steps.push(await measureAction(page, 'Tab: Today -> Train', async () => {
      await page.locator('nav button:has-text("Train"):visible').last().click();
      await page.locator('button:has-text("Start "):visible').first().waitFor({ state: 'visible', timeout: 8000 });
    }));

    steps.push(await measureAction(page, 'Tab: Train -> History', async () => {
      await page.locator('nav button:has-text("History"):visible').last().click();
      await page.locator('h1:has-text("History"):visible').waitFor({ state: 'visible', timeout: 8000 });
    }));

    steps.push(await measureAction(page, 'History -> Stats subtab', async () => {
      await page.locator('button:has-text("Stats"):visible').first().click();
      await page.locator('text=Volume per workout').first().waitFor({ state: 'visible', timeout: 8000 });
    }));

    steps.push(await measureAction(page, 'Tab: History -> Today', async () => {
      await page.locator('nav button:has-text("Today"):visible').last().click();
      await page.locator('h1:has-text("Today"):visible').waitFor({ state: 'visible', timeout: 8000 });
    }));

    steps.push(await measureAction(page, 'Sheet: Open Profile', async () => {
      await page.locator('button[aria-label^="Open profile and settings"]:visible').first().click();
      await page.locator('h2:has-text("Profile"):visible').waitFor({ state: 'visible', timeout: 6000 });
    }));

    steps.push(await measureAction(page, 'Sheet: Close Profile', async () => {
      await page.locator('button[aria-label="Close"]').last().click();
      await page.waitForTimeout(250);
    }));

    steps.push(await measureAction(page, 'Start Workout Logger + Open Keypad + Complete Set + Finish Sheet', async () => {
      const quickRoutine = page.locator('button:has-text("Full Body"):visible').first();
      if (await quickRoutine.count() > 0) {
        await quickRoutine.click();
      } else {
        await page.locator('button:has-text("Start "):visible').first().click();
      }
      await page.locator('[data-testid="workout-logger-header"]:visible').waitFor({ state: 'visible', timeout: 8000 });
      const editBtn = page.locator('button[aria-label^="Edit weight for set 1"]:visible').first();
      if (await editBtn.count() === 0) {
        await page.locator('button:has-text("Add exercise"):visible').first().click();
        await page.locator('h2:has-text("Add Exercise"):visible').waitFor({ state: 'visible', timeout: 6000 });
        await page.locator('button:has-text("Barbell"):visible, button:has-text("Bench"):visible, button:has-text("Row"):visible').first().click();
      }
      await editBtn.waitFor({ state: 'visible', timeout: 8000 });
      await editBtn.click();
      await page.locator('button:has-text("Log set 1")').last().click();
      await page.waitForTimeout(180);
      await page.locator('button[aria-label="Finish workout"]:visible').first().click();
      await page.locator('button:has-text("Save workout"):visible').waitFor({ state: 'visible', timeout: 6000 });
    }));

    steps.push(await measureAction(page, 'Save Workout -> Open Summary -> Open Share Card', async () => {
      await page.locator('button:has-text("Save workout"):visible').first().click();
      await page.locator('h2:has-text("Session Complete")').waitFor({ state: 'visible', timeout: 8000 });
      await page.locator('button:has-text("Share Graphic")').first().click();
      await page.locator('h2:has-text("Share summary")').waitFor({ state: 'visible', timeout: 8000 });
      await page.waitForFunction(() => {
        const b = Array.from(document.querySelectorAll('button')).find((el) => el.textContent?.trim() === 'Save');
        return b && !b.disabled;
      }, { timeout: 10000 });
    }));

    const finalTotals = await page.evaluate(() => ({
      totalCls: Math.round((window.__hakiTotalCls || 0) * 10000) / 10000,
      allLongTasksCount: (window.__hakiBootLongTasks || []).length,
      allLongTasksMaxMs: Math.max(0, ...(window.__hakiBootLongTasks || []).map((t) => t.duration)),
    }));

    console.log(JSON.stringify({
      dist: distSummary,
      wallDomReadyMs: Date.now() - navStart,
      boot: bootMetrics,
      steps,
      totals: finalTotals,
      consoleErrors,
      pageErrors,
    }, null, 2));

    await context.close();
  } finally {
    await browser.close().catch(() => {});
    server.httpServer.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
