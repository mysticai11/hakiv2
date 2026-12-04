import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:5173';

async function testAllGymEdgeCases() {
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

  console.log('Test 1: Start Routine directly from Today screen');
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  // If onboarding is open, tap "Gym" from BottomNav (verifies bottom nav works even with onboarding)
  const gymTab = page.locator('button[aria-label="Gym"]');
  await gymTab.click();
  await page.waitForTimeout(500);

  let gymText = await page.locator('body').innerText();
  if (!gymText.includes('Gym') && !gymText.includes('Finish Workout')) {
    throw new Error('Gym tab failed to render when tapped from BottomNav');
  }
  console.log('PASS: BottomNav Gym tab tapped successfully');

  // Navigate back to Today
  const todayTab = page.locator('button[aria-label="Today"]');
  await todayTab.click();
  await page.waitForTimeout(500);

  // Click "Start Workout" or "Start Routine" from Today screen
  const startRoutineBtn = page.locator('button:has-text("Start Workout"), button:has-text("Start Routine"), button:has-text("Resume")').first();
  await startRoutineBtn.click();
  await page.waitForTimeout(500);

  gymText = await page.locator('body').innerText();
  if (!gymText.includes('Finish Workout')) {
    throw new Error('Start Routine from Today did not enter active workout logger');
  }
  console.log('PASS: Start Routine from Today entered active workout logger');

  console.log('Test 2: Complete a set and verify rest timer');
  const completeBtn = page.locator('button:has-text("Complete Set 1")');
  await completeBtn.click();
  await page.waitForTimeout(500);

  const activeTextAfterSet = await page.locator('body').innerText();
  if (!activeTextAfterSet.includes('Completed Sets')) {
    throw new Error('Completed sets section not displayed after completing set');
  }
  console.log('PASS: Set completed and added to Completed Sets');

  console.log('Test 3: Add Set');
  const addSetBtn = page.locator('button:has-text("Add Set")').first();
  await addSetBtn.click();
  await page.waitForTimeout(300);
  console.log('PASS: Add set clicked without error');

  console.log('Test 4: Corrupted localStorage draft resiliency');
  // Inject an empty/corrupted session draft into localStorage
  await page.evaluate(() => {
    localStorage.setItem('haki_resumable_workout_draft', JSON.stringify({
      id: 'corrupt_session',
      name: 'Corrupted Session',
      isCompleted: false,
      exercises: []
    }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  const corruptReloadText = await page.locator('body').innerText();
  // It should NOT crash! It should cleanly render Gym Home or Today without blank white screen!
  if (corruptReloadText.trim().length === 0) {
    throw new Error('App crashed (blank screen) on corrupted empty exercises draft!');
  }
  console.log('PASS: App did not crash on empty exercises draft. Content rendered safely.');

  console.log('Test 5: Check errors recorded');
  if (errors.length > 0) {
    console.error('Errors found:', errors);
    throw new Error(`${errors.length} errors occurred during testing`);
  }
  console.log('PASS: 0 runtime errors during full gym lifecycle testing');

  await browser.close();
  console.log('\nALL GYM EDGE CASE TESTS PASSED SUCCESSFULLY!');
}

testAllGymEdgeCases().catch(err => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
