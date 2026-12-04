import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const FIXTURE_PATH = path.join(ROOT, 'fixtures', 'haki-demo.json');
const PORT = Number(process.env.HAKI_E2E_PORT || 4179);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function startViteServer() {
  const server = await createServer({
    root: ROOT,
    logLevel: 'silent',
    server: {
      host: '127.0.0.1',
      port: PORT,
      strictPort: true,
    },
  });
  await server.listen();
  return server;
}

async function waitForAppReady(page) {
  await page.waitForSelector('h1', { timeout: 12000 });
}

async function restoreFixtureThroughSettings(page) {
  await page.waitForSelector('[data-testid="settings-build-stamp"]', { timeout: 10000 });

  const fileInput = page.locator('input[type="file"][accept*=".json"]');
  await fileInput.setInputFiles(FIXTURE_PATH);
  await page.waitForFunction(() => {
    const txt = document.body.innerText;
    return txt.includes('23 workouts') || txt.includes('Restored') || txt.includes('Arjun');
  }, { timeout: 12000 });

  // Verify Settings build stamp & opt-in sound default
  const stampText = await page.locator('[data-testid="settings-build-stamp"]').innerText();
  assert.ok(stampText.includes('Build commit'), 'Build stamp must display commit hash');
  assert.ok(stampText.includes('Build time'), 'Build stamp must display build time');
  assert.ok(stampText.includes('Active skin'), 'Build stamp must display active skin');

  const soundSwitch = page.locator('button[role="switch"][aria-label^="Tactile sound"]');
  assert.equal(await soundSwitch.getAttribute('aria-checked'), 'false', 'Tactile sound must default OFF (opt-in)');

  // Exercise Settings toggles
  await soundSwitch.click();
  assert.equal(await soundSwitch.getAttribute('aria-checked'), 'true', 'Tactile sound toggles ON');
  await soundSwitch.click();
  assert.equal(await soundSwitch.getAttribute('aria-checked'), 'false', 'Tactile sound toggles back OFF');

  const insightsSwitch = page.locator('button[role="switch"][aria-label^="Training insights"]');
  const initialInsights = await insightsSwitch.getAttribute('aria-checked');
  await insightsSwitch.click();
  assert.notEqual(await insightsSwitch.getAttribute('aria-checked'), initialInsights, 'Training insights switch toggles');
  await insightsSwitch.click();

  await page.locator('button[aria-label="Back"]').first().click();
  await page.waitForSelector('h1:has-text("Today")', { timeout: 8000 });
}

async function run() {
  assert.ok(fs.existsSync(FIXTURE_PATH), 'fixtures/haki-demo.json must exist');
  const server = await startViteServer();
  const launchOpts = { headless: true, args: ['--no-sandbox', '--disable-gpu'] };
  if (fs.existsSync(CHROME_PATH)) launchOpts.executablePath = CHROME_PATH;

  const browser = await chromium.launch(launchOpts);
  const consoleErrors = [];

  try {
    // TEST 1: First-run onboarding flow on clean isolated context
    {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      const page = await ctx.newPage();
      page.on('pageerror', (err) => consoleErrors.push(err.message));

      await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await waitForAppReady(page);

      const welcomeTitle = page.locator('h2:has-text("Welcome to HAKI")');
      await welcomeTitle.waitFor({ state: 'visible', timeout: 8000 });
      await page.locator('input[placeholder="Your name"]').fill('Karan');
      await page.locator('button:has-text("lb")').first().click();
      await page.locator('button:has-text("kg")').first().click();
      await page.locator('button:has-text("Full Body (3 Days)")').first().click();
      await page.locator('button[type="submit"]:has-text("Start training")').click();
      await welcomeTitle.waitFor({ state: 'hidden', timeout: 8000 });
      assert.ok(await page.locator('h1:has-text("Today")').isVisible(), 'First-run finishes on Today');
      console.log('PASS 1/5: First-run onboarding flow');
      await ctx.close();
    }

    // Main fixture-backed context for Tests 2-5
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      acceptDownloads: true,
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await waitForAppReady(page);
    await page.locator('button:has-text("Restore from an existing backup")').waitFor({ state: 'visible', timeout: 8000 });
    await page.locator('button:has-text("Restore from an existing backup")').click();

    // TEST 2: Restore fixture + Settings toggles + Build stamp
    await restoreFixtureThroughSettings(page);
    console.log('PASS 2/5: Settings restore fixture, opt-in sound, toggles & build stamp');

    // TEST 3: Workout lifecycle -> in-place keypad -> log -> undo -> finish -> summary -> share export
    {
      await page.locator('button:has-text("Start "):visible').first().click();
      await page.locator('button[aria-label^="Edit weight for set 1"]').first().waitFor({ state: 'visible', timeout: 10000 });

      // Tap Weight numeral to morph bottom deck in-place into hardware keypad while set list remains visible
      await page.locator('button[aria-label^="Edit weight for set 1"]').first().click();
      await page.locator('button:has-text("Reps")').first().waitFor({ state: 'visible', timeout: 6000 });
      await page.locator('button:has-text("Reps")').first().click();
      await page.locator('button:has-text("Log set 1")').last().click();
      await page.waitForTimeout(250);

      // Verify Undo inside flush top-of-deck slot restores set cleanly
      const undoBtn = page.locator('button:has-text("Undo"):visible').first();
      await undoBtn.waitFor({ state: 'visible', timeout: 6000 });
      await undoBtn.click();
      await page.waitForTimeout(300);

      // Re-complete set 1 directly via inline 1-tap checkmark on the set row
      await page.locator('button[aria-label^="Complete set 1"]:visible').first().click();
      await page.waitForTimeout(450);

      // Tap Finish workout pill button to open Finish sheet and save
      await page.locator('button[aria-label="Finish workout"]:visible').first().click();
      const saveBtn = page.locator('button:has-text("Save workout"):visible').first();
      await saveBtn.waitFor({ state: 'visible', timeout: 6000 });
      await saveBtn.click();

      // Summary modal opens
      await page.locator('h2:has-text("Session Complete")').waitFor({ state: 'visible', timeout: 8000 });
      await page.locator('button:has-text("Share Graphic")').first().click();

      // Share card modal opens & exports PNG
      await page.locator('h2:has-text("Share summary")').waitFor({ state: 'visible', timeout: 8000 });
      const saveShareBtn = page.locator('button:has-text("Save")').last();
      await page.waitForFunction(() => {
        const b = Array.from(document.querySelectorAll('button')).find(el => el.textContent?.trim() === 'Save');
        return b && !b.disabled;
      }, { timeout: 10000 });

      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 10000 }),
        saveShareBtn.click(),
      ]);
      assert.ok(download.suggestedFilename().endsWith('.png'), 'Share card must export a .png file');

      // Close Share modal cleanly (Summary automatically closes when Share opens)
      await page.locator('button[aria-label="Close"]').last().click();
      await page.waitForTimeout(300);
      console.log('PASS 3/5: Workout -> Keypad -> Undo -> Finish -> Summary -> Share Card PNG export');
    }

    // TEST 4: History (Workouts, Calendar, Stats) + edit workout
    {
      await page.locator('nav button:has-text("History"):visible').last().click();
      await page.locator('h1:has-text("History"):visible').waitFor({ state: 'visible', timeout: 8000 });

      // Open latest logged workout and edit note/sets
      await page.waitForTimeout(350);
      await page.locator('button:has-text("Full Body"):visible').first().click();
      await page.locator('button:has-text("Edit Sets"):visible').first().waitFor({ state: 'visible', timeout: 6000 });
      await page.locator('button:has-text("Edit Sets"):visible').first().click();
      const repInput = page.locator('input[aria-label="Set 1 reps"]:visible').first();
      await repInput.waitFor({ state: 'visible', timeout: 5000 });
      await repInput.fill('9');
      await page.locator('button:has-text("Save Changes"):visible').first().click();
      await page.waitForTimeout(300);
      await page.locator('button[aria-label="Close"]:visible').last().click();
      await page.waitForTimeout(250);

      // Calendar tab
      await page.locator('button:has-text("Calendar"):visible').first().click();
      await page.locator('button[aria-label="Previous month"]:visible').waitFor({ state: 'visible', timeout: 5000 });

      // Stats tab
      await page.locator('button:has-text("Stats"):visible').first().click();
      await page.locator('text=Muscle balance').first().waitFor({ state: 'visible', timeout: 5000 });
      console.log('PASS 4/5: History Workouts edit + Calendar + Stats');
    }

    // TEST 5: Body weigh-in, Split editing, and Back-stack via app's own handler
    {
      // Open Body from Profile shortcut or direct History Stats link / Today
      await page.locator('nav button:has-text("Today"):visible').last().click();
      await page.locator('h1:has-text("Today"):visible').waitFor({ state: 'visible', timeout: 6000 });

      await page.locator('button:has-text("Log body weight"):visible').first().click();
      await page.locator('button:has-text("Save Weigh-In"):visible').first().waitFor({ state: 'visible', timeout: 8000 });
      await page.locator('button:has-text("Save Weigh-In"):visible').first().click();
      await page.waitForTimeout(300);

      // Back to Today via app's back handler
      await page.evaluate(() => window.__hakiTriggerBack?.());
      await page.locator('h1:has-text("Today"):visible').waitFor({ state: 'visible', timeout: 6000 });

      // Navigate Today -> Profile -> Settings -> Manage Weekly Split
      await page.locator('button[aria-label^="Open profile and settings"]:visible').click();
      await page.locator('button[aria-label="Open Settings"]:visible').click();
      await page.locator('button:has-text("Manage Weekly Split"):visible').first().click();
      await page.locator('text=Deload week').first().waitFor({ state: 'visible', timeout: 8000 });
      const deloadSwitch = page.locator('button[role="switch"][aria-label="Deload week"]:visible').first();
      const beforeDeload = await deloadSwitch.getAttribute('aria-checked');
      await deloadSwitch.click();
      assert.notEqual(await deloadSwitch.getAttribute('aria-checked'), beforeDeload, 'Deload week toggles');

      // Open Switch Split sheet inside Split, verify app back handler pops sheet first, then Split -> Settings -> Today
      await page.locator('button:has-text("Switch Split"):visible').first().click();
      await page.locator('button[aria-label="Close"]:visible').last().waitFor({ state: 'visible', timeout: 6000 });

      await page.evaluate(() => window.__hakiTriggerBack?.());
      await page.waitForTimeout(300);
      assert.ok(await deloadSwitch.isVisible(), 'First back must close sheet and keep Split visible');

      await page.evaluate(() => window.__hakiTriggerBack?.());
      await page.waitForSelector('[data-testid="settings-build-stamp"]', { timeout: 6000 });
      await page.evaluate(() => window.__hakiTriggerBack?.());
      await page.locator('h1:has-text("Today"):visible').waitFor({ state: 'visible', timeout: 6000 });

      // In-workout LIFO back stack: on-demand keypad -> close back to logbook -> minimize cover back to Today
      await page.locator('button:has-text("Start"):visible, button:has-text("Train"):visible, button:has-text("Log another"):visible').first().click();
      await page.locator('button[aria-label^="Edit weight for set 1"]:visible').first().waitFor({ state: 'visible', timeout: 8000 });
      await page.locator('button[aria-label^="Edit weight for set 1"]:visible').first().click();
      await page.locator('button[aria-label="Close keypad"]:visible').first().waitFor({ state: 'visible', timeout: 5000 });
      await page.evaluate(() => window.__hakiTriggerBack?.());
      await page.locator('button[aria-label="Close keypad"]').waitFor({ state: 'hidden', timeout: 5000 });
      await page.evaluate(() => window.__hakiTriggerBack?.());
      await page.locator('h1:has-text("Today"):visible').waitFor({ state: 'visible', timeout: 6000 });
      await page.locator('button:has-text("Continue "):visible').first().waitFor({ state: 'visible', timeout: 6000 });
      console.log('PASS 5/5: Body weigh-in, Split deload + sheet, and LIFO Back handler');
    }

    assert.equal(consoleErrors.length, 0, `Unexpected page errors: ${consoleErrors.join('; ')}`);
    await context.close();
    console.log('\nALL 5 CHARACTERIZATION E2E SUITES PASSED');
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((err) => {
  console.error('CHARACTERIZATION E2E FAILED:', err);
  process.exit(1);
});
