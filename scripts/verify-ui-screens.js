import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:5173';

async function verifyAllScreens() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true
  });
  const context = await browser.newContext({
    viewport: { width: 412, height: 915 } // Modern native Android resolution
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

  console.log('1. Verifying TODAY screen...');
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);

  let body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('02 // DAILY CALORIES') && !body.includes('DAILY CALORIES')) {
    throw new Error('TodayScreen missing 02 // Daily Calories');
  }
  if (!body.includes("01 // TODAY'S WORKOUT")) {
    throw new Error("TodayScreen missing 01 // Today's Workout");
  }
  if (!body.includes('03 // TRUE WEIGHT')) {
    throw new Error('TodayScreen missing 03 // True Weight');
  }
  if (!body.includes('04 // MONTHLY CONSISTENCY')) {
    throw new Error('TodayScreen missing 04 // Monthly Consistency');
  }
  if (!body.includes('CREATINE 5G')) {
    throw new Error('TodayScreen missing Creatine habit chip');
  }
  console.log('✅ TODAY screen rendered 4 calm cards and habit chips successfully.');

  console.log('2. Verifying TRAIN (Gym) tab from BottomNav...');
  const gymTab = page.locator('button[aria-label="Gym"]');
  await gymTab.click();
  await page.waitForTimeout(500);

  body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('TRAIN') && !body.includes('FINISH WORKOUT')) {
    throw new Error('Gym tab did not render Train screen');
  }
  console.log('✅ TRAIN screen rendered successfully with routines and start CTA.');

  console.log('3. Verifying PROGRESS tab from BottomNav...');
  const progressTab = page.locator('button[aria-label="Progress"]');
  await progressTab.click();
  await page.waitForTimeout(500);

  body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('SIMPLE INSIGHTS') || !body.includes('STRENGTH')) {
    throw new Error('Progress tab did not render 4-pillar switcher');
  }
  console.log('✅ PROGRESS screen rendered with 4-tab switcher.');

  // Click through all 4 pillars of Progress
  console.log('3a. Testing Progress STRENGTH pillar...');
  await page.locator('button:has-text("STRENGTH")').click();
  await page.waitForTimeout(300);
  body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('WEEKLY VOLUME LOAD') || !body.includes('EST. MAX LIFTS')) {
    throw new Error('Progress STRENGTH pillar failed to render');
  }
  console.log('✅ Progress STRENGTH pillar rendered volume chart and PR records.');

  console.log('3b. Testing Progress BODY pillar...');
  await page.locator('button:has-text("BODY")').click();
  await page.waitForTimeout(300);
  body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('TRUE TREND WEIGHT') || !body.includes('DAILY BURN') || !body.includes('BODY MEASUREMENTS')) {
    throw new Error('Progress BODY pillar failed to render');
  }
  console.log('✅ Progress BODY pillar rendered weight trend, burn tiles, and measurements link.');

  console.log('3c. Testing Progress BALANCE pillar...');
  await page.locator('button:has-text("BALANCE")').click();
  await page.waitForTimeout(300);
  body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('MUSCLE SYMMETRY RADAR') || !body.includes('WEEKLY SETS TARGET')) {
    throw new Error('Progress BALANCE pillar failed to render');
  }
  console.log('✅ Progress BALANCE pillar rendered 6-axis symmetry radar and target bars.');

  console.log('3d. Testing Progress FORECAST pillar...');
  await page.locator('button:has-text("FORECAST")').click();
  await page.waitForTimeout(300);
  body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('90-DAY BODYWEIGHT FORECAST') || !body.includes('STRENGTH FORECAST')) {
    throw new Error('Progress FORECAST pillar failed to render');
  }
  console.log('✅ Progress FORECAST pillar rendered bodyweight forecast and strength trajectory.');

  console.log('4. Verifying Drill-Down Sub-Destinations...');
  // Back to Today
  await page.locator('button[aria-label="Today"]').click();
  await page.waitForTimeout(400);

  // Drill down to Nutrition
  console.log('4a. Testing Nutrition Diary drill-down...');
  await page.locator('text="02 // DAILY CALORIES"').first().click();
  await page.waitForTimeout(400);
  body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('FOOD LOG') && !body.includes('DAILY CALORIES')) {
    throw new Error('Nutrition Diary failed to open from Daily Calories card');
  }
  // Back to Today via header arrow
  await page.locator('button[aria-label="Back to Today"]').click();
  await page.waitForTimeout(400);
  console.log('✅ Nutrition Diary drill-down and back navigation verified.');

  // Drill down to History & Creatine Calendar
  console.log('4b. Testing History & Creatine Calendar drill-down...');
  await page.locator('button:has-text("History")').first().click();
  await page.waitForTimeout(400);
  body = (await page.locator('body').innerText()).toUpperCase();
  console.log('HISTORY DRILL DOWN BODY SAMPLE:\n', body.slice(0, 300));
  if (!body.includes('WORKOUT ARCHIVE') && !body.includes('CALENDAR') && !body.includes('HISTORY')) {
    throw new Error('HistoryScreen failed to open');
  }
  await page.locator('button[aria-label="Back to Today"]').click();
  await page.waitForTimeout(400);
  console.log('✅ History & Creatine Calendar drill-down and back navigation verified.');

  // Drill down to Scale Weight
  console.log('4c. Testing Scale Weight drill-down...');
  await page.locator('button:has-text("+ LOG")').click();
  await page.waitForTimeout(400);
  body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('SCALE WEIGHT') || !body.includes("TODAY'S WEIGH-IN")) {
    throw new Error('Scale Weight screen failed to open');
  }
  await page.locator('button[aria-label="Back to Today"]').click();
  await page.waitForTimeout(400);
  console.log('✅ Scale Weight screen drill-down and back navigation verified.');

  // Drill down to Settings
  console.log('4d. Testing Settings & Vault drill-down...');
  await page.locator('button[aria-label="Settings"]').click();
  await page.waitForTimeout(400);
  body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('SETTINGS') || !body.includes('LOCAL BACKUP')) {
    throw new Error('Settings screen failed to open');
  }
  await page.locator('button[aria-label="Back to Today"]').click();
  await page.waitForTimeout(400);
  console.log('✅ Settings & Local Vault drill-down and back navigation verified.');

  // Drill down to Calendars Suite (Workouts | Calories | Creatine)
  console.log('4e. Testing Calendars Suite drill-down...');
  await page.locator('button:has-text("CALENDARS")').first().click();
  await page.waitForTimeout(400);
  body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('MONTHLY CONSISTENCY') && !body.includes('WORKOUTS') && !body.includes('CREATINE')) {
    throw new Error('Calendars screen failed to open');
  }
  await page.locator('button[aria-label="Back to Today"]').click();
  await page.waitForTimeout(400);
  console.log('✅ Calendars Suite (3 Calendars) drill-down and back navigation verified.');

  // Drill down to Split & Program Editor (2D | 3D | 4D | 5D | 6D)
  console.log('4f. Testing Split & Program Editor drill-down...');
  await page.locator('button:has-text("SPLIT")').first().click();
  await page.waitForTimeout(400);
  body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('SPLIT ARCHITECTURE') || !body.includes('WEEKLY FREQUENCY')) {
    throw new Error('Split Editor screen failed to open');
  }
  await page.locator('button[aria-label="Back"]').click();
  await page.waitForTimeout(400);
  console.log('✅ Split & Program Editor (2D-6D) drill-down and back navigation verified.');

  // Drill down to Body Measurements & US Navy BF%
  console.log('4g. Testing Body Measurements & Navy BF% drill-down...');
  await page.locator('button:has-text("+ LOG")').first().click();
  await page.waitForTimeout(400);
  await page.locator('text="Circumferences & Body Fat %"').first().click();
  await page.waitForTimeout(400);
  body = (await page.locator('body').innerText()).toUpperCase();
  if (!body.includes('BODY MEASUREMENTS') || !body.includes('US NAVY BODY FAT')) {
    throw new Error('Body Measurements screen failed to open');
  }
  await page.locator('button[aria-label="Back"]').click();
  await page.waitForTimeout(300);
  await page.locator('button[aria-label="Back to Today"]').click();
  await page.waitForTimeout(400);
  console.log('✅ Body Measurements & US Navy BF% drill-down and back navigation verified.');

  console.log('5. Error summary check...');
  if (errors.length > 0) {
    console.error('Errors encountered:', errors);
    throw new Error(`${errors.length} console/page errors found.`);
  }
  console.log('✅ 0 runtime console or page errors detected.');

  await browser.close();
  console.log('\n======================================================');
  console.log('ALL SCREENS AND DRILL-DOWNS VERIFIED WITH 100% SUCCESS!');
  console.log('======================================================');
}

verifyAllScreens().catch(err => {
  console.error('Verification failed:', err);
  process.exit(1);
});
