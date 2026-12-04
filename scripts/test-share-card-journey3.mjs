import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

async function test() {
  const browser = await chromium.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
  });
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

  await page.goto('http://localhost:4173');

  // Finish onboarding quickly
  console.log('Navigated, checking onboarding...');
  const nextBtn = page.locator('button[data-testid="onboarding-next-btn"]');
  while (await nextBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
    await nextBtn.click();
    await page.waitForTimeout(200);
  }

  console.log('Onboarding done, starting workout...');
  const startBtn = page.locator('button:has-text("Start Workout →"), button:has-text("START WORKOUT")').first();
  await startBtn.waitFor({ state: 'visible', timeout: 5000 });
  await startBtn.click();
  await page.waitForTimeout(500);

  console.log('Logging all sets...');
  const logAllBtn = page.locator('button:has-text("LOG ALL")').first();
  if (await logAllBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await logAllBtn.click();
    await page.waitForTimeout(400);
  }

  console.log('Reloading...');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  const continueBtn = page.locator('button:has-text("CONTINUE WORKOUT")').or(page.locator('[data-testid="dock-tab-gym"]')).first();
  await continueBtn.waitFor({ state: 'visible', timeout: 5000 });
  await continueBtn.click();
  await page.waitForTimeout(400);

  console.log('Set options...');
  const setOptionsBtn = page.locator('button[aria-label*="Options for set"]').first();
  if (await setOptionsBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await setOptionsBtn.click();
    await page.waitForTimeout(300);
    const warmupOpt = page.locator('text=Insert Warm-Up Ramp').first();
    if (await warmupOpt.isVisible({ timeout: 1000 }).catch(() => false)) {
      await warmupOpt.click();
      await page.waitForTimeout(300);
    }
  }

  console.log('Clicking finish...');
  const finishBtn = page.locator('button:has-text("FINISH")').first();
  await finishBtn.click();
  await page.waitForTimeout(600);

  console.log('Checking shareCardBtn...');
  const shareCardBtn = page.locator('button:has-text("Share workout card"), button[aria-label*="Share"]').first();
  const isVis = await shareCardBtn.isVisible();
  console.log('shareCardBtn isVisible:', isVis);
  if (isVis) {
    const text = await shareCardBtn.innerText();
    const disabled = await shareCardBtn.getAttribute('disabled');
    const ariaLabel = await shareCardBtn.getAttribute('aria-label');
    const html = await shareCardBtn.evaluate(el => el.outerHTML);
    console.log('shareCardBtn text:', text, 'disabled:', disabled, 'aria-label:', ariaLabel);
    console.log('shareCardBtn outerHTML:', html);

    console.log('Clicking shareCardBtn...');
    await shareCardBtn.click();
    await page.waitForTimeout(1000);

    const dialogs = await page.locator('[role="dialog"]').all();
    console.log('Dialogs count:', dialogs.length);
    for (const d of dialogs) {
      const dLabel = await d.getAttribute('aria-label');
      const dVis = await d.isVisible();
      console.log('Dialog aria-label:', dLabel, 'visible:', dVis);
    }
  }

  await browser.close();
}

test().catch(err => {
  console.error(err);
  process.exit(1);
});
