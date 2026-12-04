import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:4173';

async function testJ3() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
  });

  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36'
  });

  const page = await context.newPage();
  page.on('pageerror', e => console.error('PAGEERROR:', e.message));
  page.on('console', m => {
    if (m.type() === 'error') console.error('CONSOLE ERROR:', m.text());
  });

  await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);

  // Step through Onboarding
  await page.locator('button:has-text("Set Up My Plan")').click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Male', exact: true }).click();
  await page.locator('#onboarding-age').fill('25');
  await page.locator('#onboarding-height').fill('178');
  await page.locator('#onboarding-weight').fill('78');
  await page.locator('[data-testid="onboarding-next-btn"]').click();
  await page.waitForTimeout(300);

  // Select muscle_gain
  await page.locator('[data-testid="goal-muscle_gain"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-testid="onboarding-next-btn"]').click();
  await page.waitForTimeout(300);

  // Training Experience
  await page.locator('button:has-text("Intermediate")').or(page.locator('text=Intermediate')).first().click();
  await page.waitForTimeout(200);
  await page.locator('[data-testid="onboarding-next-btn"]').click();
  await page.waitForTimeout(300);

  // Split selection (4D)
  await page.locator('button:has-text("4 Days")').or(page.locator('text=4 Days')).first().click();
  await page.waitForTimeout(200);
  await page.locator('[data-testid="onboarding-next-btn"]').click();
  await page.waitForTimeout(300);

  // Equipment
  await page.locator('[data-testid="onboarding-next-btn"]').click();
  await page.waitForTimeout(300);

  // Final Review & Finish
  const finishSetupBtn = page.locator('button:has-text("Finish Setup & Enter HAKI")').or(page.locator('button:has-text("Finish Setup")')).first();
  await finishSetupBtn.click();
  await page.waitForTimeout(1000);

  console.log('Onboarding complete!');

  // Navigate to Gym
  await page.locator('[data-testid="dock-tab-gym"]').click();
  await page.waitForTimeout(500);

  // Start workout if not started
  const startBtn = page.locator('button:has-text("START WORKOUT")').or(page.locator('button:has-text("CONTINUE WORKOUT")')).first();
  if (await startBtn.isVisible()) {
    await startBtn.click();
    await page.waitForTimeout(500);
  }

  // Complete set 1
  const set1CompleteBtn = page.locator('button[aria-label="Complete set 1"]').first();
  if (await set1CompleteBtn.isVisible()) {
    await set1CompleteBtn.click();
    await page.waitForTimeout(400);
  }

  // Reload page
  console.log('Reloading page...');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  // Resume workout
  const continueBtn = page.locator('button:has-text("CONTINUE WORKOUT")').or(page.locator('[data-testid="dock-tab-gym"]')).first();
  await continueBtn.click();
  await page.waitForTimeout(400);

  // Options for set
  console.log('Clicking options for set...');
  const setOptionsBtn = page.locator('button[aria-label*="Options for set"]').first();
  await setOptionsBtn.click();
  await page.waitForTimeout(400);

  const warmupOpt = page.locator('text=Insert Warm-Up Ramp').first();
  console.log('warmupOpt isVisible:', await warmupOpt.isVisible({ timeout: 2000 }));
  console.log('warmupOpt boundingBox:', await warmupOpt.boundingBox());

  try {
    await warmupOpt.click({ timeout: 5000 });
    console.log('✓ Successfully clicked warmupOpt!');
  } catch (err) {
    console.error('Click error details:', err.message);
  }

  await browser.close();
}

testJ3();
