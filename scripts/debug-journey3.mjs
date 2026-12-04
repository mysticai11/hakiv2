import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

async function debug() {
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
  page.on('console', msg => console.log('[PAGE]', msg.text()));
  page.on('pageerror', err => console.log('[PAGE ERR]', err.message));

  await page.goto('http://localhost:4173');

  // Journey 1 Onboarding
  console.log('Completing onboarding...');
  const nextBtn = page.locator('button[data-testid="onboarding-next-btn"]');
  while (await nextBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    // Select answers if needed
    const ageInput = page.locator('input[placeholder="e.g. 26"]');
    if (await ageInput.isVisible().catch(() => false)) {
      await ageInput.fill('25');
    }
    const heightInput = page.locator('input[placeholder="e.g. 178"]');
    if (await heightInput.isVisible().catch(() => false)) {
      await heightInput.fill('180');
    }
    const weightInput = page.locator('input[placeholder="e.g. 78"]');
    if (await weightInput.isVisible().catch(() => false)) {
      await weightInput.fill('80');
    }
    await nextBtn.click();
    await page.waitForTimeout(300);
  }

  // Check if still in onboarding
  const stillOnboarding = await page.locator('button[data-testid="onboarding-next-btn"]').isVisible().catch(() => false);
  console.log('Still onboarding?', stillOnboarding);

  // Go to Gym
  console.log('Navigating to Gym...');
  await page.locator('[data-testid="dock-tab-gym"]').click();
  await page.waitForTimeout(400);

  // Start workout or splits
  const startBtn = page.locator('button:has-text("Start Workout →"), button:has-text("START WORKOUT"), button:has-text("Start Workout")').first();
  if (await startBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    console.log('Found startBtn, clicking...');
    await startBtn.click();
    await page.waitForTimeout(500);
  } else {
    console.log('StartBtn not visible, checking routine cards...');
    const routineCard = page.locator('button:has-text("START ROUTINE"), button:has-text("START WORKOUT")').first();
    if (await routineCard.isVisible({ timeout: 3000 }).catch(() => false)) {
      await routineCard.click();
      await page.waitForTimeout(500);
    }
  }

  // Log all sets
  console.log('Logging all sets...');
  const logAllBtn = page.locator('button:has-text("LOG ALL")').first();
  if (await logAllBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await logAllBtn.click();
    await page.waitForTimeout(500);
  }

  // Reload
  console.log('Reloading...');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  // Resume workout
  console.log('Resuming workout...');
  const continueBtn = page.locator('button:has-text("CONTINUE WORKOUT")').or(page.locator('[data-testid="dock-tab-gym"]')).first();
  await continueBtn.waitFor({ state: 'visible', timeout: 5000 });
  await continueBtn.click();
  await page.waitForTimeout(500);

  // Finish workout
  console.log('Clicking FINISH...');
  const finishBtn = page.locator('button:has-text("FINISH")').first();
  await finishBtn.waitFor({ state: 'visible', timeout: 5000 });
  await finishBtn.click();
  await page.waitForTimeout(500);

  // Share card button
  console.log('Inspecting share card button...');
  const shareCardBtn = page.locator('button:has-text("Share workout card"), button[aria-label*="Share"]').first();
  const isVis = await shareCardBtn.isVisible({ timeout: 3000 }).catch(() => false);
  console.log('shareCardBtn visible:', isVis);
  if (isVis) {
    const text = await shareCardBtn.innerText();
    const disabled = await shareCardBtn.getAttribute('disabled');
    const ariaLabel = await shareCardBtn.getAttribute('aria-label');
    const bounds = await shareCardBtn.boundingBox();
    console.log({ text, disabled, ariaLabel, bounds });

    console.log('Clicking shareCardBtn...');
    await shareCardBtn.click();
    await page.waitForTimeout(1000);

    const shareModal = page.locator('[role="dialog"][aria-label="Workout Share Card"]');
    const isModalVis = await shareModal.isVisible().catch(() => false);
    console.log('shareModal isVisible:', isModalVis);

    const allDialogs = await page.locator('[role="dialog"]').all();
    console.log('Total dialogs:', allDialogs.length);
    for (const d of allDialogs) {
      console.log('Dialog:', await d.getAttribute('aria-label'), 'visible:', await d.isVisible());
    }
  }

  await browser.close();
}

debug().catch(err => {
  console.error(err);
  process.exit(1);
});
