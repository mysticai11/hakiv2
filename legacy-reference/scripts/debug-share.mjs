import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' });
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
  });
  const page = await context.newPage();
  await page.goto('http://localhost:4173');
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    try {
      const dbs = await indexedDB.databases();
      for (const db of dbs) {
        if (db.name) indexedDB.deleteDatabase(db.name);
      }
    } catch {}
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);

  // Setup Plan
  await page.locator('button:has-text("Set Up My Plan")').click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Male', exact: true }).click();
  await page.locator('#onboarding-age').fill('24');
  await page.locator('#onboarding-height').fill('178');
  await page.locator('#onboarding-weight').fill('78');
  await page.locator('[data-testid="onboarding-next-btn"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-testid="goal-muscle_gain"]').click();
  await page.locator('[data-testid="onboarding-next-btn"]').click();
  await page.waitForTimeout(300);
  await page.locator('button:has-text("4D")').click();
  await page.locator('[data-testid="onboarding-next-btn"]').click();
  await page.waitForTimeout(300);
  await page.locator('button:has-text("Finish & Start →")').click();
  await page.waitForTimeout(600);

  // Journey 2: Custom Split
  await page.locator('[data-testid="dock-tab-gym"]').click();
  await page.waitForTimeout(300);
  const splitsBtn = page.locator('button:has-text("Splits & Plan")');
  await splitsBtn.waitFor({ state: 'visible', timeout: 4000 });
  await splitsBtn.click();
  await page.waitForTimeout(300);
  await page.locator('button:has-text("+ CUSTOM")').click();
  await page.waitForTimeout(300);
  const titleInput = page.locator('input[placeholder="e.g., 4-Day Powerbuilding"]');
  await titleInput.fill('Beta Upper Lower');
  const wedBtn = page.locator('button:has-text("Wed")');
  if (await wedBtn.isVisible()) {
    await wedBtn.click();
    await page.waitForTimeout(100);
  }
  await page.locator('button:has-text("Proceed to Day Setup →")').click();
  await page.waitForTimeout(300);
  await page.locator('button:has-text("Review & Activate →")').click();
  await page.waitForTimeout(300);
  await page.locator('button:has-text("Save & Activate Program")').click();
  await page.waitForTimeout(600);

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);

  // Journey 3: Start workout
  const startBtn = page.locator('button:has-text("START WORKOUT")')
    .or(page.locator('button:has-text("Start Workout →")'))
    .or(page.locator('button:has-text("Start Optional Routine →")'))
    .or(page.locator('button:has-text("TRAIN ANYWAY (AD-HOC)")'))
    .first();
  await startBtn.waitFor({ state: 'visible', timeout: 5000 });
  await startBtn.click();
  await page.waitForTimeout(600);

  // Log all
  const logAllBtn = page.locator('button:has-text("LOG ALL")').first();
  if (await logAllBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await logAllBtn.click();
    await page.waitForTimeout(400);
  } else {
    const set1 = page.locator('button[aria-label="Complete set 1"]').first();
    await set1.click();
    await page.waitForTimeout(400);
  }

  // Reload mid-workout
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);

  const continueBtn = page.locator('button:has-text("CONTINUE WORKOUT")').or(page.locator('[data-testid="dock-tab-gym"]')).first();
  await continueBtn.waitFor({ state: 'visible', timeout: 5000 });
  await continueBtn.click();
  await page.waitForTimeout(600);

  // Set Options & Warm-Up Ramp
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

  // Low Sleep Mode Toggle
  const lowSleepBtn = page.locator('button:has-text("LOW SLEEP")');
  if (await lowSleepBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await lowSleepBtn.click();
    await page.waitForTimeout(200);
    await lowSleepBtn.click();
    await page.waitForTimeout(200);
  }

  // Click Finish
  const finishBtn = page.locator('button:has-text("FINISH")').first();
  await finishBtn.click();
  await page.waitForTimeout(500);

  // Inspect the preview sheet buttons
  const previewButtons = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('button')).map(b => ({
      text: b.innerText.trim(),
      ariaLabel: b.getAttribute('aria-label'),
      disabled: b.disabled,
      testid: b.getAttribute('data-testid')
    }));
  });
  console.log('Buttons on finish preview screen:\n', JSON.stringify(previewButtons, null, 2));

  const shareCardBtn = page.locator('button:has-text("Share workout card"), button[aria-label*="Share"]').first();
  console.log('shareCardBtn count:', await page.locator('button:has-text("Share workout card"), button[aria-label*="Share"]').count());
  console.log('shareCardBtn text:', await shareCardBtn.innerText());
  console.log('shareCardBtn disabled?', await shareCardBtn.isDisabled());

  await shareCardBtn.click();
  await page.waitForTimeout(600);

  const shareModal = page.locator('[role="dialog"][aria-label="Workout Share Card"]');
  console.log('shareModal isVisible?', await shareModal.isVisible());

  await browser.close();
})();
