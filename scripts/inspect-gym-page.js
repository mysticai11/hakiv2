import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:5173';

async function inspectGym() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }
  });
  const page = await context.newPage();

  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      errors.push(`Console Error: ${msg.text()}`);
    }
  });
  page.on('pageerror', err => {
    errors.push(`Page Error: ${err.message}\n${err.stack}`);
  });

  console.log('--- Step 1: Navigate to app ---');
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });

  // Check if onboarding is visible
  const skipBtn = page.locator('button:has-text("Skip to App")');
  if (await skipBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    console.log('Onboarding is showing. Tapping Skip to App.');
    await skipBtn.click();
    await page.waitForTimeout(500);
  }

  console.log('--- Step 2: Click Gym tab ---');
  const gymTab = page.locator('button[aria-label="Gym"]');
  await gymTab.click();
  await page.waitForTimeout(500);

  // Check what is rendered on Gym screen
  const textGymHome = await page.locator('body').innerText();
  console.log('Gym Screen Heading Present?', textGymHome.includes('Gym'));
  console.log('Scheduled Workout Present?', textGymHome.includes('Start Scheduled Workout') || textGymHome.includes('Start Push Day A'));

  console.log('--- Step 3: Start a workout ---');
  const startBtn = page.locator('button:has-text("Start Scheduled Workout"), button:has-text("Start Push Day A")').first();
  if (await startBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await startBtn.click();
    await page.waitForTimeout(500);
  }

  const activeText = await page.locator('body').innerText();
  console.log('Active Logger Finish Workout Present?', activeText.includes('Finish Workout'));
  console.log('Active Logger Set 1 Present?', activeText.includes('Set 1'));
  console.log('Complete Set Button Present?', activeText.includes('Complete Set'));

  console.log('--- Step 4: Reload page with active workout ---');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  // If onboarding pops up again on reload, that would block everything!
  const skipBtnReload = page.locator('button:has-text("Skip to App")');
  if (await skipBtnReload.isVisible({ timeout: 1000 }).catch(() => false)) {
    console.log('WARNING: Onboarding popped up again on reload!');
    await skipBtnReload.click();
    await page.waitForTimeout(500);
  }

  // Switch to gym tab if not already on gym tab
  const gymTabReload = page.locator('button[aria-label="Gym"]');
  if (await gymTabReload.isVisible({ timeout: 1000 }).catch(() => false)) {
    await gymTabReload.click();
    await page.waitForTimeout(500);
  }

  const reloadedText = await page.locator('body').innerText();
  console.log('After reload - Finish Workout Present?', reloadedText.includes('Finish Workout'));
  console.log('After reload - Full text:\n', reloadedText.slice(0, 500));

  console.log('--- Step 5: Errors detected ---');
  console.log('Total errors:', errors.length);
  errors.forEach(e => console.error(e));

  await browser.close();
}

inspectGym().catch(err => {
  console.error('Inspection failed:', err);
  process.exit(1);
});
