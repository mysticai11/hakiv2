import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(import.meta.dirname, '..');
const FIXTURE_PATH = path.join(ROOT, 'fixtures', 'haki-demo.json');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const stage = process.argv[2] === 'after' ? 'after' : 'before';
const OUT_DIR = path.join(ROOT, 'docs', 'contact-sheet', stage);
fs.mkdirSync(OUT_DIR, { recursive: true });

const SIZES = [
  { name: '360x640', width: 360, height: 640 },
  { name: '390x844', width: 390, height: 844 },
];
const THEMES = ['dark', 'light'];

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    try {
      localStorage.setItem('haki_preferences', JSON.stringify({ theme: t }));
      localStorage.setItem('haki_theme', t);
    } catch {}
    const isLight = t === 'light';
    document.documentElement.classList.toggle('theme-light', isLight);
    document.documentElement.classList.toggle('theme-dark', !isLight);
    document.documentElement.style.backgroundColor = isLight ? '#F2F2F7' : '#000000';
    document.documentElement.style.colorScheme = isLight ? 'light' : 'dark';
  }, theme);
  await page.waitForTimeout(180);
}

async function waitStable(page) {
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(380);
}

async function capture() {
  const port = 4181;
  const server = await createServer({
    root: ROOT,
    logLevel: 'silent',
    server: { host: '127.0.0.1', port, strictPort: true },
  });
  await server.listen();
  const baseUrl = `http://127.0.0.1:${port}`;

  const launchOpts = { headless: true, args: ['--no-sandbox', '--disable-gpu'] };
  if (fs.existsSync(CHROME_PATH)) launchOpts.executablePath = CHROME_PATH;
  const browser = await chromium.launch(launchOpts);

  const captured = [];

  try {
    for (const sz of SIZES) {
      for (const theme of THEMES) {
        // 1) Onboarding isolated snapshot
        {
          const ctx = await browser.newContext({ viewport: { width: sz.width, height: sz.height }, hasTouch: true, isMobile: true });
          const page = await ctx.newPage();
          await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
          await page.waitForSelector('h2:has-text("Welcome to HAKI")', { timeout: 10000 });
          await setTheme(page, theme);
          await waitStable(page);
          const f = path.join(OUT_DIR, `01_onboarding_${sz.name}_${theme}.png`);
          await page.screenshot({ path: f });
          captured.push(path.basename(f));
          await ctx.close();
        }

        // 2) Restored fixture matrix
        const ctx = await browser.newContext({ viewport: { width: sz.width, height: sz.height }, hasTouch: true, isMobile: true });
        const page = await ctx.newPage();
        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('h1', { timeout: 10000 });

        await page.locator('button:has-text("Restore from an existing backup")').waitFor({ state: 'visible', timeout: 8000 });
        await page.locator('button:has-text("Restore from an existing backup")').click();
        await page.waitForSelector('[data-testid="settings-build-stamp"]', { timeout: 8000 });
        await page.locator('input[type="file"][accept*=".json"]').setInputFiles(FIXTURE_PATH);
        await page.waitForFunction(() => document.body.innerText.includes('23 workouts') || document.body.innerText.includes('Restored'), { timeout: 10000 });
        await setTheme(page, theme);
        await waitStable(page);

        // Settings
        {
          const f = path.join(OUT_DIR, `08_settings_${sz.name}_${theme}.png`);
          await page.screenshot({ path: f });
          captured.push(path.basename(f));
        }

        // Split (via Settings -> Manage Weekly Split)
        await page.locator('button:has-text("Manage Weekly Split"):visible').first().click();
        await page.waitForSelector('text=Deload week', { timeout: 8000 });
        await waitStable(page);
        {
          const f = path.join(OUT_DIR, `07_split_${sz.name}_${theme}.png`);
          await page.screenshot({ path: f });
          captured.push(path.basename(f));
        }
        await page.locator('button[aria-label="Back"]:visible').first().click();
        await page.waitForSelector('[data-testid="settings-build-stamp"]', { timeout: 8000 });

        // Back to Today
        await page.locator('button[aria-label="Back"]:visible').first().click();
        await page.waitForSelector('h1:has-text("Today")', { timeout: 8000 });
        await waitStable(page);
        {
          const f = path.join(OUT_DIR, `02_today_${sz.name}_${theme}.png`);
          await page.screenshot({ path: f });
          captured.push(path.basename(f));
        }

        // Body (via Body weight header card)
        await page.locator('button[aria-label="Open Body tracker"]:visible').first().click();
        await page.waitForSelector('button:has-text("Log weight")', { timeout: 8000 });
        await waitStable(page);
        {
          const f = path.join(OUT_DIR, `06_body_${sz.name}_${theme}.png`);
          await page.screenshot({ path: f });
          captured.push(path.basename(f));
        }
        await page.locator('button[aria-label="Back"]:visible').first().click();
        await page.waitForSelector('h1:has-text("Today")', { timeout: 8000 });

        // History: Workouts, Calendar, Stats
        await page.locator('nav button:has-text("History"):visible').last().click();
        await page.waitForSelector('h1:has-text("History")', { timeout: 8000 });
        await waitStable(page);
        {
          const f = path.join(OUT_DIR, `05a_history_workouts_${sz.name}_${theme}.png`);
          await page.screenshot({ path: f });
          captured.push(path.basename(f));
        }
        await page.locator('button:has-text("Calendar"):visible').first().click();
        await waitStable(page);
        {
          const f = path.join(OUT_DIR, `05b_history_calendar_${sz.name}_${theme}.png`);
          await page.screenshot({ path: f });
          captured.push(path.basename(f));
        }
        await page.locator('button:has-text("Stats"):visible').first().click();
        await waitStable(page);
        {
          const f = path.join(OUT_DIR, `05c_history_stats_${sz.name}_${theme}.png`);
          await page.screenshot({ path: f });
          captured.push(path.basename(f));
        }

        // Back to Today -> Active Workout -> Keypad -> Complete -> Summary -> Share Card
        await page.locator('nav button:has-text("Today"):visible').last().click();
        await page.locator('button:has-text("Start workout"):visible').first().click();
        await page.locator('button[aria-label^="Edit weight for set 1"]').first().waitFor({ state: 'visible', timeout: 8000 });
        await waitStable(page);
        {
          const f = path.join(OUT_DIR, `03a_workout_active_${sz.name}_${theme}.png`);
          await page.screenshot({ path: f });
          captured.push(path.basename(f));
        }

        await page.locator('button[aria-label^="Edit weight for set 1"]').first().click();
        await page.locator('button:has-text("Reps")').first().waitFor({ state: 'visible', timeout: 6000 });
        await waitStable(page);
        {
          const f = path.join(OUT_DIR, `03b_workout_keypad_${sz.name}_${theme}.png`);
          await page.screenshot({ path: f });
          captured.push(path.basename(f));
        }

        await page.locator('button:has-text("Reps"):visible').first().click();
        await page.locator('button:has-text("Log set"):visible').last().click();
        await page.waitForTimeout(300);

        await page.locator('button[aria-label="Finish workout"]:visible').first().click();
        await page.locator('button:has-text("Save workout")').first().waitFor({ state: 'visible', timeout: 6000 });
        await page.locator('button:has-text("Save workout")').first().click();
        await page.locator('h2:has-text("Session Complete")').waitFor({ state: 'visible', timeout: 8000 });
        await waitStable(page);
        {
          const f = path.join(OUT_DIR, `04a_summary_${sz.name}_${theme}.png`);
          await page.screenshot({ path: f });
          captured.push(path.basename(f));
        }

        await page.locator('button:has-text("Share Graphic")').first().click();
        await page.locator('h2:has-text("Share summary")').waitFor({ state: 'visible', timeout: 8000 });
        await page.waitForFunction(() => {
          const b = Array.from(document.querySelectorAll('button')).find(el => el.textContent?.trim() === 'Save');
          return b && !b.disabled;
        }, { timeout: 10000 });
        await waitStable(page);
        {
          const f = path.join(OUT_DIR, `04b_share_${sz.name}_${theme}.png`);
          await page.screenshot({ path: f });
          captured.push(path.basename(f));
        }

        await ctx.close();
      }
    }
    console.log(`Captured ${captured.length} screenshots into ${OUT_DIR}`);
  } finally {
    await browser.close();
    await server.close();
  }
}

capture().catch((err) => {
  console.error('Contact sheet capture failed:', err);
  process.exit(1);
});
