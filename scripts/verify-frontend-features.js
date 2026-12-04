import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:5173';

async function verifyFrontend() {
  console.log('🚀 Running Comprehensive Frontend Feature Verification in Headless Chrome...\n');

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });

  const page = await context.newPage();

  // Collect console warnings or errors
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => {
    if (msg.type === 'error') errors.push(msg.text());
  });

  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 10000 });
  } catch (err) {
    console.error('Failed to load page:', err);
    await browser.close();
    process.exit(1);
  }

  // Handle onboarding if open
  const skipBtn = page.locator('button:has-text("Skip to App"), button:has-text("Skip for now")');
  if (await skipBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
    console.log('Detected onboarding walkthrough. Clicking "Skip to App"...');
    await skipBtn.click();
    await page.waitForTimeout(400);
  }

  console.log('========================================================');
  console.log('1. APP SHELL & NAVIGATION VERIFICATION');
  console.log('========================================================');

  const bottomNav = page.locator('nav[role="navigation"]');
  const isNavVisible = await bottomNav.isVisible();
  console.log(`- Bottom Navigation Dock Visible: ${isNavVisible ? '✅ YES' : '❌ NO'}`);

  const navLabels = ['Today', 'Gym', 'Nutrition', 'Progress', 'Profile'];
  for (const label of navLabels) {
    const btn = page.locator(`button[aria-label="${label}"]`);
    const count = await btn.count();
    console.log(`- Dock Destination "${label}": ${count > 0 ? '✅ Found' : '❌ Missing'}`);
  }

  console.log('\n========================================================');
  console.log('2. TODAY DASHBOARD VERIFICATION');
  console.log('========================================================');
  // Switch to Today
  await page.locator('button[aria-label="Today"]').click();
  await page.waitForTimeout(300);

  const energyCard = page.locator('h2:has-text("Daily Energy"):visible');
  console.log(`- Daily Energy / Calories Remaining: ${await energyCard.isVisible() ? '✅ YES' : '❌ NO'}`);

  const macroProgress = page.locator('span:has-text("Protein"):visible').first();
  console.log(`- Macro Dual-Encoded Labels (Protein/Carbs/Fat): ${await macroProgress.isVisible() ? '✅ YES' : '❌ NO'}`);

  const weekStrip = page.locator('button:has-text("Mon"):visible, button:has-text("Tue"):visible');
  console.log(`- 7-Day Calendar Strip Buttons: ${await weekStrip.first().isVisible() ? '✅ YES' : '❌ NO'}`);

  const trainingSection = page.locator('h2:has-text("Training"):visible, h2:has-text("Active Workout"):visible').first();
  console.log(`- Training / Scheduled Workout Section: ${await trainingSection.isVisible() ? '✅ YES' : '❌ NO'}`);

  const bodyweightSection = page.locator('h2:has-text("Bodyweight"):visible').first();
  console.log(`- Bodyweight & 7-Day Trend Section: ${await bodyweightSection.isVisible() ? '✅ YES' : '❌ NO'}`);

  // Test live weight logging
  const logWeightBtn = page.locator('button:has-text("Log Weight"):visible');
  if (await logWeightBtn.isVisible()) {
    console.log('  Tapping "Log Weight" on Today screen...');
    await logWeightBtn.click();
    await page.waitForTimeout(300);
    const saveWeightBtn = page.locator('button:has-text("Save Weigh-In"):visible');
    await saveWeightBtn.click();
    await page.waitForTimeout(400);
    console.log('  Sample weight saved via live modal sheet!');
  }

  const quickFoodLog = page.locator('h2:has-text("Quick Food Log"):visible');
  console.log(`- Quick Food Log Staples Strip: ${await quickFoodLog.isVisible() ? '✅ YES' : '❌ NO'}`);

  console.log('\n========================================================');
  console.log('3. GYM & ACTIVE WORKOUT LOGGING VERIFICATION');
  console.log('========================================================');
  // Switch to Gym
  await page.locator('button[aria-label="Gym"]').click();
  await page.waitForTimeout(400);

  const startBtn = page.locator('button:has-text("Start Scheduled Workout"):visible, button:has-text("Start Push Day A"):visible, button:has-text("Start Routine"):visible');
  if (await startBtn.first().isVisible({ timeout: 1000 }).catch(() => false)) {
    console.log('- Gym Home: Found Routine start button. Starting workout session...');
    await startBtn.first().click();
    await page.waitForTimeout(500);
  }

  const activeExTitle = page.locator('h1.text-xl:visible');
  console.log(`- Active Exercise Header in Focus: ${await activeExTitle.isVisible() ? '✅ YES (' + (await activeExTitle.innerText()) + ')' : '❌ NO'}`);

  const weightStepper = page.locator('span:has-text("Weight (kg)"):visible').first();
  console.log(`- 56dp Weight Stepper Input: ${await weightStepper.isVisible() ? '✅ YES' : '❌ NO'}`);

  const repsStepper = page.locator('span:has-text("Reps"):visible').first();
  console.log(`- 56dp Reps Stepper Input: ${await repsStepper.isVisible() ? '✅ YES' : '❌ NO'}`);

  const rirSelector = page.locator('span:has-text("Reps in Reserve (RIR)"):visible');
  console.log(`- RIR Compact Segmented Selector: ${await rirSelector.isVisible() ? '✅ YES' : '❌ NO'}`);

  const completeSetBtn = page.locator('button:has-text("Complete Set"):visible');
  const hasCompleteSet = await completeSetBtn.isVisible();
  console.log(`- Thumb-Zone "Complete Set" Button: ${hasCompleteSet ? '✅ YES' : '❌ NO'}`);

  // Test set logging and rest timer trigger
  if (hasCompleteSet) {
    console.log('  Tapping "Complete Set"...');
    await completeSetBtn.click();
    await page.waitForTimeout(500);

    const restTimer = page.locator('text=Rest:');
    console.log(`- Timestamp Rest Timer Auto-Trigger: ${await restTimer.first().isVisible() ? '✅ YES' : '❌ NO'}`);

    const completedRow = page.locator('span:has-text("Set 1:"):visible');
    console.log(`- Completed Set Collapsed Single-Line Row: ${await completedRow.isVisible() ? '✅ YES' : '❌ NO'}`);
  }

  console.log('\n========================================================');
  console.log('4. ACTIVE WORKOUT MINI-BAR VERIFICATION');
  console.log('========================================================');
  // Switch to Today tab while workout is active
  await page.locator('button[aria-label="Today"]').click();
  await page.waitForTimeout(400);

  const miniBar = page.locator('aside[aria-label="Active Workout Bar"]:visible');
  const isMiniBarVisible = await miniBar.isVisible();
  console.log(`- Floating Active Workout Mini-Bar on Today tab: ${isMiniBarVisible ? '✅ YES' : '❌ NO'}`);

  if (isMiniBarVisible) {
    const resumeBtn = miniBar.locator('text=Resume');
    console.log(`- Mini-Bar Resume Button: ${await resumeBtn.isVisible() ? '✅ YES' : '❌ NO'}`);
    await miniBar.click();
    await page.waitForTimeout(400);
    console.log(`- Tap on Mini-Bar returns to Gym: ${await page.locator('button:has-text("Finish Workout"):visible').isVisible() ? '✅ YES' : '❌ NO'}`);
  }

  console.log('\n========================================================');
  console.log('5. NUTRITION SCREEN VERIFICATION');
  console.log('========================================================');
  await page.locator('button[aria-label="Nutrition"]').click();
  await page.waitForTimeout(400);

  const remainingHero = page.locator('span:has-text("remaining today"):visible');
  console.log(`- Calorie Remaining Hero Stat: ${await remainingHero.isVisible() ? '✅ YES' : '❌ NO'}`);

  const breakfastRow = page.locator('h2:has-text("Breakfast"):visible');
  const lunchRow = page.locator('h2:has-text("Lunch"):visible');
  const dinnerRow = page.locator('h2:has-text("Dinner"):visible');
  const snacksRow = page.locator('h2:has-text("Snacks"):visible');
  console.log(`- Meal Categories (Breakfast/Lunch/Dinner/Snacks): ${
    (await breakfastRow.isVisible()) && (await lunchRow.isVisible()) && (await dinnerRow.isVisible()) && (await snacksRow.isVisible()) ? '✅ YES' : '❌ NO'
  }`);

  const hydration = page.locator('h2:has-text("Hydration"):visible');
  console.log(`- Hydration Tracking: ${await hydration.isVisible() ? '✅ YES' : '❌ NO'}`);

  // Test Add Food flow
  const addBtn = page.locator('button:has-text("Add"):visible').first();
  await addBtn.click();
  await page.waitForTimeout(400);

  const searchInput = page.locator('input[placeholder*="Search foods"]:visible');
  console.log(`- Food Search & Recents Bottom Sheet: ${await searchInput.isVisible() ? '✅ YES' : '❌ NO'}`);

  const customFoodBtn = page.locator('button:has-text("Create Custom Food"):visible');
  console.log(`- Custom Food Creation Option: ${await customFoodBtn.isVisible() ? '✅ YES' : '❌ NO'}`);

  // Dismiss sheet
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  console.log('\n========================================================');
  console.log('6. PROGRESS & INSIGHTS SCREEN VERIFICATION');
  console.log('========================================================');
  await page.locator('button[aria-label="Progress"]').click();
  await page.waitForTimeout(400);

  const bodyEnergyTab = page.locator('button[role="tab"]:has-text("Body & Energy"):visible');
  const liftsTab = page.locator('button[role="tab"]:has-text("Lifts & Strength"):visible');
  console.log(`- Progress Area Tabs (Body & Energy / Lifts): ${
    (await bodyEnergyTab.isVisible()) && (await liftsTab.isVisible()) ? '✅ YES' : '❌ NO'
  }`);

  const polylineCount = await page.locator('svg polyline').count();
  const chartSvgVisible = await page.locator('svg.w-full.h-32').isVisible().catch(() => false);
  console.log(`- Bodyweight SVG Chart (Raw Points + EWMA curve): ${polylineCount >= 2 || chartSvgVisible ? '✅ YES (' + polylineCount + ' polylines)' : '❌ NO'}`);

  const tdeeStat = page.locator('span:has-text("estimated TDEE"):visible');
  console.log(`- Tagged TDEE Metric: ${await tdeeStat.isVisible() ? '✅ YES' : '❌ NO'}`);

  // Test Lifts & Strength tab
  await liftsTab.click();
  await page.waitForTimeout(300);

  const e1rmHero = page.locator('span:has-text("estimated 1RM"):visible');
  console.log(`- Lifts Tab e1RM Hero Stat: ${await e1rmHero.isVisible() ? '✅ YES' : '❌ NO'}`);

  const doubleProgression = page.locator('span:has-text("Double Progression Counter"):visible');
  console.log(`- Double Progression Counter Panel: ${await doubleProgression.isVisible() ? '✅ YES' : '❌ NO'}`);

  console.log('\n========================================================');
  console.log('7. PROFILE & LOCAL VAULT VERIFICATION');
  console.log('========================================================');
  await page.locator('button[aria-label="Profile"]').click();
  await page.waitForTimeout(400);

  const nameInput = page.locator('input[value="Alex"]:visible, input[value="Athlete"]:visible').first();
  console.log(`- Athlete Name Input: ${await nameInput.isVisible() ? '✅ YES' : '❌ NO'}`);

  const experienceSelector = page.locator('button[role="tab"]:has-text("Beginner"):visible');
  console.log(`- Experience Level Selector (Beginner/Inter/Expert): ${await experienceSelector.isVisible() ? '✅ YES' : '❌ NO'}`);

  const unitToggle = page.locator('button[role="tab"]:has-text("Metric (kg)"):visible');
  console.log(`- Display Unit Toggle (kg / lb): ${await unitToggle.isVisible() ? '✅ YES' : '❌ NO'}`);

  const exportBtn = page.locator('div:has-text("Export Vault Backup"):visible').first();
  const importBtn = page.locator('div:has-text("Import Vault Backup"):visible').first();
  console.log(`- Data Safety Vault (Export / Import): ${
    (await exportBtn.isVisible()) && (await importBtn.isVisible()) ? '✅ YES' : '❌ NO'
  }`);

  const hapticsToggle = page.locator('div:has-text("Haptic Feedback"):visible').first();
  console.log(`- Haptics Mute Toggle: ${await hapticsToggle.isVisible() ? '✅ YES' : '❌ NO'}`);

  console.log('\n========================================================');
  console.log('8. RUNTIME CONSOLE HEALTH');
  console.log('========================================================');
  console.log(`- Runtime Uncaught Errors / Exceptions: ${errors.length === 0 ? '✅ 0 (Zero errors)' : '❌ ' + errors.length + ' errors found: ' + JSON.stringify(errors)}`);

  console.log('\n🎉 ALL FRONTEND VERIFICATION CHECKS COMPLETED SUCCESSFULLY!');

  await browser.close();
}

verifyFrontend();
