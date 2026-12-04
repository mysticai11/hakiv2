import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:4173';

async function inspectJ3() {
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

  // Wipe
  await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  // Quick Onboarding
  await page.locator('button:has-text("Set Up My Plan")').click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Male', exact: true }).click();
  await page.locator('#onboarding-age').fill('25');
  await page.locator('#onboarding-height').fill('178');
  await page.locator('#onboarding-weight').fill('78');
  await page.locator('[data-testid="onboarding-next-btn"]').click();
  await page.waitForTimeout(200);

  await page.locator('[data-testid="goal-muscle_gain"]').click();
  await page.locator('button:has-text("Intermediate")').click();
  await page.locator('button:has-text("Yes, I Take It")').click();
  await page.locator('[data-testid="onboarding-next-btn"]').click();
  await page.waitForTimeout(200);

  await page.locator('button:has-text("4D")').click();
  await page.locator('[data-testid="onboarding-next-btn"]').click();
  await page.waitForTimeout(200);

  await page.locator('[data-testid="onboarding-next-btn"]').click();
  await page.waitForTimeout(500);

  console.log('Onboarding done, now on Today...');

  // Start Workout
  await page.locator('[data-testid="dock-tab-gym"]').click();
  await page.waitForTimeout(500);

  const startWorkoutBtn = page.locator('button:has-text("Start Workout →"), button:has-text("START WORKOUT")').first();
  if (await startWorkoutBtn.isVisible().catch(() => false)) {
    await startWorkoutBtn.click();
    await page.waitForTimeout(500);
  }

  // Complete set 1
  const logAllBtn = page.locator('button:has-text("LOG ALL")').or(page.locator('button[aria-label="Complete all prescribed sets"]')).first();
  if (await logAllBtn.isVisible().catch(() => false)) {
    await logAllBtn.click();
    await page.waitForTimeout(400);
  } else {
    const s1 = page.locator('button[aria-label="Complete set 1"]').first();
    if (await s1.isVisible()) await s1.click();
    await page.waitForTimeout(400);
  }

  // Reload page
  console.log('Reloading mid-workout...');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  // Continue workout
  const cont = page.locator('button:has-text("CONTINUE WORKOUT")').or(page.locator('[data-testid="dock-tab-gym"]')).first();
  console.log('cont button text:', await cont.innerText().catch(() => 'none'));
  await cont.click();
  await page.waitForTimeout(1000);

  const screen = await page.evaluate(() => document.documentElement.dataset.screen);
  console.log('Current data-screen:', screen);
  const text = await page.evaluate(() => document.body.innerText);
  console.log('Body text first 400 chars:', text.slice(0, 400));

  console.log('Looking for Options for set button...');
  const setOptionsBtn = page.locator('button[aria-label*="Options for set"]').first();
  console.log('Options button exists?', await setOptionsBtn.count());
  console.log('Options button visible?', await setOptionsBtn.isVisible());

  if (await setOptionsBtn.isVisible()) {
    await setOptionsBtn.click();
    await page.waitForTimeout(500);

    const dialogInfo = await page.evaluate(() => {
      const d = document.querySelector('[role="dialog"]');
      if (!d) return null;
      const rect = d.getBoundingClientRect();
      const style = window.getComputedStyle(d);
      return {
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        display: style.display,
        visibility: style.visibility,
        opacity: style.opacity,
        zIndex: style.zIndex,
        parentDisplay: d.parentElement ? window.getComputedStyle(d.parentElement).display : null,
        parentRect: d.parentElement ? d.parentElement.getBoundingClientRect() : null,
        innerTextSnippet: d.innerText.slice(0, 200)
      };
    });
    console.log('Dialog Info:', JSON.stringify(dialogInfo, null, 2));

    const warmupOpt = page.locator('text=Insert Warm-Up Ramp').first();
    console.log('warmupOpt count:', await warmupOpt.count());
    if (await warmupOpt.count() > 0) {
      console.log('warmupOpt isVisible:', await warmupOpt.isVisible());
      console.log('warmupOpt boundingBox:', await warmupOpt.boundingBox());
    }
  }

  await browser.close();
}

inspectJ3();
