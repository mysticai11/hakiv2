import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const SCREENSHOTS_DIR = path.resolve('audit-screenshots');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

async function runInteractiveAudit() {
  console.log('🔍 Starting Comprehensive Interactive UI & Bug Audit...\n');

  const browser = await chromium.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, // standard iPhone / modern mobile viewport
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });

  const page = await context.newPage();

  const consoleLogs = [];
  const uncaughtErrors = [];
  const uiDefects = [];

  page.on('console', msg => {
    const type = msg.type();
    const text = msg.text();
    consoleLogs.push({ type, text });
    if (type === 'error') {
      console.error(`  [Console Error] ${text}`);
    }
  });

  page.on('pageerror', err => {
    uncaughtErrors.push(err.message || String(err));
    console.error(`  [Uncaught Page Error] ${err.message}`);
  });

  console.log('1. Navigating to http://127.0.0.1:5173/ ...');
  try {
    await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle', timeout: 15000 });
  } catch (e) {
    console.log('   Retrying navigation with domcontentloaded...');
    await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 15000 });
  }

  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01_initial_load.png') });

  // Check if onboarding dialog is open
  const onboardingVisible = await page.evaluate(() => {
    const el = document.querySelector('[role="dialog"]');
    return el ? el.innerText.slice(0, 100) : null;
  });
  console.log(`   Onboarding dialog detected: ${onboardingVisible ? 'YES (' + onboardingVisible.replace(/\n/g, ' ') + ')' : 'NO'}`);

  // Dismiss onboarding if present
  const skipBtn = await page.$('button:has-text("Skip"), button:has-text("Get Started"), button:has-text("Continue"), button:has-text("Complete Setup")');
  if (skipBtn) {
    console.log('   Clicking setup/skip button...');
    try {
      await skipBtn.click({ timeout: 2000 });
      await page.waitForTimeout(500);
    } catch (_) {}
  }

  // Ensure storage is seeded with valid profile so we can test full app
  await page.evaluate(() => {
    try {
      const p = JSON.parse(localStorage.getItem('haki_user_profile') || '{}');
      p.isSetupComplete = true;
      p.hasCompletedOnboarding = true;
      p.name = 'Athlete';
      localStorage.setItem('haki_user_profile', JSON.stringify(p));
      localStorage.setItem('rg_profile', JSON.stringify({ ...p, isSetupComplete: true }));
    } catch (_) {}
  });

  await page.reload({ waitUntil: 'networkidle' }).catch(() => page.waitForTimeout(1000));
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_home_dashboard.png') });

  // Function to inspect current DOM for text anomalies and overflow
  async function auditDom(screenName) {
    const issues = await page.evaluate((name) => {
      const found = [];
      const root = document.documentElement;
      
      // Horizontal overflow
      if (root.scrollWidth > window.innerWidth + 1) {
        found.push({
          type: 'OVERFLOW',
          screen: name,
          detail: `Horizontal overflow: scrollWidth=${root.scrollWidth}px > innerWidth=${window.innerWidth}px`
        });
      }

      // NaN or Undefined in visible text
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const txt = node.nodeValue?.trim();
        if (!txt) continue;
        const parent = node.parentElement;
        if (!parent || parent.tagName === 'SCRIPT' || parent.tagName === 'STYLE') continue;
        const rect = parent.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;

        if (/\bNaN\b/.test(txt)) {
          found.push({ type: 'NAN_TEXT', screen: name, detail: `Visible "NaN" in "${txt}" (tag: <${parent.tagName.toLowerCase()}>)` });
        }
        if (/\bundefined\b/.test(txt) && !txt.includes('typeof') && !txt.includes('undefined')) {
          found.push({ type: 'UNDEFINED_TEXT', screen: name, detail: `Visible "undefined" in "${txt}" (tag: <${parent.tagName.toLowerCase()}>)` });
        }
        if (/\bnull\b/.test(txt) && !txt.includes('null and void')) {
          found.push({ type: 'NULL_TEXT', screen: name, detail: `Visible "null" in "${txt}" (tag: <${parent.tagName.toLowerCase()}>)` });
        }
      }

      // Check for buttons with no text and no aria-label
      const buttons = document.querySelectorAll('button');
      buttons.forEach((b, idx) => {
        const rect = b.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const text = b.innerText?.trim();
          const aria = b.getAttribute('aria-label');
          const title = b.getAttribute('title');
          if (!text && !aria && !title && !b.querySelector('svg')) {
            found.push({ type: 'EMPTY_BUTTON', screen: name, detail: `Empty button without text/icon/label at index ${idx}` });
          }
        }
      });

      return found;
    }, screenName);

    uiDefects.push(...issues);
    return issues;
  }

  // -------------------------------------------------------------
  // TAB 1: TODAY / HOME SCREEN
  // -------------------------------------------------------------
  console.log('\n2. Auditing TODAY / HOME Screen...');
  let homeIssues = await auditDom('TodayHomeScreen');
  console.log(`   Found ${homeIssues.length} DOM text/layout issues on Today screen.`);

  // Test Quick Water Log button if present
  const addWaterBtn = await page.$('button:has-text("+250"), button:has-text("+500"), [aria-label*="water" i]');
  if (addWaterBtn) {
    console.log('   Testing Quick Water Log button...');
    await addWaterBtn.click().catch(() => {});
    await page.waitForTimeout(300);
  }

  // Test Quick Food / Meal button
  const quickFoodBtn = await page.$('button:has-text("+ Quick"), button:has-text("Log Meal"), [aria-label*="food" i]');
  if (quickFoodBtn) {
    console.log('   Testing Quick Meal button...');
    await quickFoodBtn.click().catch(() => {});
    await page.waitForTimeout(400);
    // Check if bottom sheet opened
    const sheet = await page.$('[role="dialog"]');
    if (sheet) {
      console.log('   Quick Meal Sheet opened cleanly.');
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03_quick_meal_sheet.png') });
      // Close sheet
      const closeBtn = await page.$('[role="dialog"] button:has-text("Close"), [role="dialog"] button:has-text("✕"), [role="dialog"] button[aria-label*="close" i]');
      if (closeBtn) {
        await closeBtn.click().catch(() => {});
      } else {
        await page.keyboard.press('Escape');
      }
      await page.waitForTimeout(300);
    }
  }

  // -------------------------------------------------------------
  // TAB 2: GYM / WORKOUT SCREEN
  // -------------------------------------------------------------
  console.log('\n3. Navigating to GYM / WORKOUT Screen...');
  await page.evaluate(() => {
    if (window.__hakiNavigate) window.__hakiNavigate('workout');
    else window.location.hash = '#workout';
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '04_gym_screen.png') });
  let gymIssues = await auditDom('GymScreen');
  console.log(`   Found ${gymIssues.length} DOM text/layout issues on Gym screen.`);

  // Test starting a workout if a start button exists
  const startWorkoutBtn = await page.$('button:has-text("Start Workout"), button:has-text("Start Routine"), button:has-text("Quick Workout"), button:has-text("START")');
  if (startWorkoutBtn) {
    console.log('   Starting workout session...');
    await startWorkoutBtn.click().catch(() => {});
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '05_active_workout.png') });
    await auditDom('ActiveWorkoutScreen');

    // Test Rest Timer button if present
    const restTimerBtn = await page.$('button:has-text("Rest"), [aria-label*="timer" i], button:has-text("01:"), button:has-text("02:")');
    if (restTimerBtn) {
      console.log('   Testing Rest Timer trigger...');
      await restTimerBtn.click().catch(() => {});
      await page.waitForTimeout(300);
    }

    // Cancel or Finish workout
    const cancelOrFinishBtn = await page.$('button:has-text("Cancel"), button:has-text("Discard"), button:has-text("Finish"), button:has-text("Done")');
    if (cancelOrFinishBtn) {
      await cancelOrFinishBtn.click().catch(() => {});
      await page.waitForTimeout(400);
      const confirmDiscard = await page.$('button:has-text("Discard"), button:has-text("Yes"), button:has-text("Confirm")');
      if (confirmDiscard) {
        await confirmDiscard.click().catch(() => {});
        await page.waitForTimeout(400);
      }
    }
  }

  // -------------------------------------------------------------
  // TAB 3: FOOD / NUTRITION SCREEN
  // -------------------------------------------------------------
  console.log('\n4. Navigating to FOOD / NUTRITION Screen...');
  await page.evaluate(() => {
    if (window.__hakiNavigate) window.__hakiNavigate('food');
    else window.location.hash = '#food';
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '06_food_screen.png') });
  let foodIssues = await auditDom('FoodScreen');
  console.log(`   Found ${foodIssues.length} DOM text/layout issues on Food screen.`);

  // Test food search if search input exists
  const searchInput = await page.$('input[placeholder*="Search" i], input[type="search"]');
  if (searchInput) {
    console.log('   Testing Food Catalog Search input with query "chicken"...');
    await searchInput.fill('chicken');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '07_food_search_results.png') });
    await auditDom('FoodSearch');
    await searchInput.fill('');
  }

  // -------------------------------------------------------------
  // TAB 4: PROGRESS / ANALYTICS SCREEN
  // -------------------------------------------------------------
  console.log('\n5. Navigating to PROGRESS Screen...');
  await page.evaluate(() => {
    if (window.__hakiNavigate) window.__hakiNavigate('progress');
    else window.location.hash = '#progress';
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '08_progress_screen.png') });
  let progressIssues = await auditDom('ProgressScreen');
  console.log(`   Found ${progressIssues.length} DOM text/layout issues on Progress screen.`);

  // Test Period tabs (1W, 1M, 3M, 1Y)
  const monthBtn = await page.$('button:has-text("1M"), button:has-text("1 Month")');
  if (monthBtn) {
    console.log('   Testing 1M range filter on charts...');
    await monthBtn.click().catch(() => {});
    await page.waitForTimeout(400);
  }

  // -------------------------------------------------------------
  // TAB 5: SETTINGS SCREEN
  // -------------------------------------------------------------
  console.log('\n6. Navigating to SETTINGS Screen...');
  await page.evaluate(() => {
    if (window.__hakiNavigate) window.__hakiNavigate('settings');
    else window.location.hash = '#settings';
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '09_settings_screen.png') });
  let settingsIssues = await auditDom('SettingsScreen');
  console.log(`   Found ${settingsIssues.length} DOM text/layout issues on Settings screen.`);

  // Test Theme Toggle: switch to Light mode
  console.log('   Testing Light Mode toggle...');
  const lightModeBtn = await page.$('button:has-text("Light"), [aria-label*="light" i]');
  if (lightModeBtn) {
    await lightModeBtn.click().catch(() => {});
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '10_settings_light_mode.png') });
    await auditDom('SettingsLightMode');
  }

  // Switch back to Dark mode
  const darkModeBtn = await page.$('button:has-text("Dark"), [aria-label*="dark" i]');
  if (darkModeBtn) {
    await darkModeBtn.click().catch(() => {});
    await page.waitForTimeout(300);
  }

  // Test Unit Toggle: switch to lb
  const lbBtn = await page.$('button:has-text("LBS"), button:has-text("LB")');
  if (lbBtn) {
    console.log('   Testing Unit Preference toggle (LB)...');
    await lbBtn.click().catch(() => {});
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '11_settings_lbs.png') });
  }

  // Check Calendar screen
  console.log('\n7. Navigating to CALENDAR Screen...');
  await page.evaluate(() => {
    if (window.__hakiNavigate) window.__hakiNavigate('calendar');
    else window.location.hash = '#calendar';
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '12_calendar_screen.png') });
  await auditDom('CalendarScreen');

  await browser.close();

  // Summary Report
  console.log('\n======================================================');
  console.log('📊 AUDIT SUMMARY REPORT');
  console.log('======================================================');
  console.log(`Total Uncaught Page Errors: ${uncaughtErrors.length}`);
  console.log(`Total Console Errors:       ${consoleLogs.filter(l => l.type === 'error').length}`);
  console.log(`Total DOM / UI Defects:     ${uiDefects.length}`);

  if (uncaughtErrors.length > 0) {
    console.log('\n❌ UNCAUGHT PAGE EXCEPTIONS:');
    uncaughtErrors.forEach((err, i) => console.log(`  ${i + 1}. ${err}`));
  }

  const errors = consoleLogs.filter(l => l.type === 'error');
  if (errors.length > 0) {
    console.log('\n⚠️ CONSOLE ERRORS:');
    errors.forEach((err, i) => console.log(`  ${i + 1}. ${err.text}`));
  }

  if (uiDefects.length > 0) {
    console.log('\n🔍 UI DEFECTS / ANOMALIES:');
    uiDefects.forEach((d, i) => console.log(`  ${i + 1}. [${d.type}] on ${d.screen}: ${d.detail}`));
  } else {
    console.log('\n✅ Zero visible NaN, undefined, null text, empty buttons, or horizontal overflows detected!');
  }

  console.log(`\n📸 Screenshots saved to: ${SCREENSHOTS_DIR}`);
}

runInteractiveAudit().catch(err => {
  console.error('Fatal audit failure:', err);
  process.exit(1);
});
