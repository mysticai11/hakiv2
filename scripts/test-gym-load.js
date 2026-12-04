import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:5173';

async function testGymLoad() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true
  });
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }
  });

  page.on('console', msg => console.log('LOG:', msg.type(), msg.text()));
  page.on('pageerror', err => console.log('ERROR:', err.message, err.stack));

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  console.log('App loaded successfully');

  // Dismiss onboarding by clicking "Skip to App"
  const skipBtn = page.locator('button:has-text("Skip to App")');
  if (await skipBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await skipBtn.click();
    console.log('Clicked "Skip to App"');
    await page.waitForTimeout(500);
  }

  // Find Gym tab in bottom nav
  const gymTab = page.locator('button[aria-label="Gym"]');
  await gymTab.click();
  console.log('Navigated to Gym tab');
  await page.waitForTimeout(1000);

  // Click start workout button
  const startBtn = page.locator('button:has-text("Start Scheduled Workout")');
  if (await startBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    console.log('Found start button, clicking...');
    await startBtn.click();
    await page.waitForTimeout(1000);
    console.log('Active workout screen rendered');
  } else {
    console.log('Start button not found');
  }

  // Check what is visible on the page
  const textContent = await page.locator('body').innerText();
  console.log('\n--- Visible Text Preview ---');
  console.log(textContent.slice(0, 500));

  await browser.close();
}

testGymLoad().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
