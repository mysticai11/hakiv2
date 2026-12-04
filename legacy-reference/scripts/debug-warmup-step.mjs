import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:4173';

async function debug() {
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
    localStorage.setItem('haki_onboarding_completed', 'true');
    const p = JSON.parse(localStorage.getItem('haki_preferences') || '{}');
    p.onboardingCompleted = true;
    localStorage.setItem('haki_preferences', JSON.stringify(p));
  });

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);

  // Navigate to Gym
  const gymTab = page.locator('[data-testid="dock-tab-gym"]').first();
  await gymTab.click();
  await page.waitForTimeout(500);

  console.log('On Gym Screen...');
  const setOptionsBtn = page.locator('button[aria-label*="Options for set"]').first();
  console.log('Options btn visible?', await setOptionsBtn.isVisible());
  if (await setOptionsBtn.isVisible()) {
    await setOptionsBtn.click();
    await page.waitForTimeout(500);

    const warmupOpt = page.locator('text=Insert Warm-Up Ramp').first();
    console.log('warmupOpt visible?', await warmupOpt.isVisible());
    const box = await warmupOpt.boundingBox();
    console.log('warmupOpt boundingBox:', box);

    try {
      console.log('Attempting click with 3s timeout...');
      await warmupOpt.click({ timeout: 3000 });
      console.log('Clicked successfully!');
    } catch (err) {
      console.error('Click failed:', err.message);
    }
  }

  await browser.close();
}

debug();
