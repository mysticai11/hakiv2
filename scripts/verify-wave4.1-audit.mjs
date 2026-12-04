import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:4173';

async function runAudit() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
  });

  const viewports = [
    { name: 'Compact Mobile (360x740)', width: 360, height: 740 },
    { name: 'Large Mobile (430x932)', width: 430, height: 932 },
    { name: 'Responsive DevTools (459x726)', width: 459, height: 726 }
  ];

  for (const vp of viewports) {
    for (const theme of ['dark', 'light']) {
      console.log(`\n======================================================`);
      console.log(`📱 RUNNING WAVE 4.1 AUDIT: ${vp.name} [THEME: ${theme.toUpperCase()}]`);
      console.log(`======================================================`);

      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true
      });

      const page = await context.newPage();
      const consoleErrors = [];
      page.on('console', msg => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', err => {
        consoleErrors.push(err.message);
      });

      // Seed localStorage before page load
      await page.addInitScript(({ th }) => {
        const minProfile = JSON.stringify({
          isSetupComplete: true,
          hasCompletedOnboarding: true,
          name: 'Audit Athlete',
          weightKg: 80,
          heightCm: 175,
          age: 25,
          sex: 'male',
          experienceLevel: 'intermediate',
          primaryGoal: 'muscle_gain',
          trackingFocus: 'both',
          weeklyFrequency: 4,
          workoutDays: ['mon', 'wed', 'fri', 'sat'],
          equipment: ['barbell', 'dumbbell'],
          takesCreatine: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        localStorage.setItem('haki_user_profile', minProfile);
        localStorage.setItem('haki_ui_mode', 'pro');
        localStorage.setItem('haki_preferences', JSON.stringify({ theme: th, uiMode: 'pro' }));
        localStorage.setItem('haki_theme', th);
      }, { th: theme });

      await page.goto(BASE_URL);
      await page.waitForTimeout(1400);

      // Force dismiss boot splash if still present
      await page.evaluate(() => {
        document.querySelectorAll('[class*="z-\\[120\\]"]').forEach(el => {
          el.style.display = 'none';
        });
      });
      await page.waitForTimeout(200);

      // 1. Verify 100% Edge-to-Edge Width on .app-frame (0px side borders)
      console.log('  → Verifying 0px side borders & edge-to-edge full bleed...');
      const frameMetrics = await page.evaluate(() => {
        const frame = document.querySelector('.app-frame');
        const rect = frame.getBoundingClientRect();
        return {
          frameWidth: rect.width,
          windowWidth: window.innerWidth,
          frameLeft: rect.left,
          bodyBg: window.getComputedStyle(document.body).backgroundColor
        };
      });

      assert.equal(
        Math.round(frameMetrics.frameWidth),
        frameMetrics.windowWidth,
        `Expected .app-frame to fill 100% of viewport width (${frameMetrics.windowWidth}px), got ${frameMetrics.frameWidth}px`
      );
      assert.equal(
        Math.round(frameMetrics.frameLeft),
        0,
        `Expected .app-frame left to be 0px, got ${frameMetrics.frameLeft}px`
      );
      console.log(`  ✓ .app-frame fills 100% edge-to-edge (${frameMetrics.frameWidth}px == ${frameMetrics.windowWidth}px, 0px borders)`);

      // 2. Test Settings Screen Crash Fix & Navigation
      console.log('  → Opening SettingsScreen via top-left Profile Photo pill...');
      const profilePill = page.locator('button[data-testid="header-profile-pill"]');
      await profilePill.waitFor({ state: 'visible', timeout: 5000 });
      await profilePill.click();
      await page.waitForTimeout(600);

      // Verify SettingsScreen is visible and NOT crashed into ErrorBoundary
      const errorBoundary = await page.locator('text=Something went wrong').isVisible().catch(() => false);
      assert.equal(errorBoundary, false, 'SettingsScreen must not crash into ErrorBoundary');

      const settingsHeading = page.locator('h1:has-text("Profile & Settings"), button:has-text("PROFILE"), button:has-text("SETTINGS")');
      assert.ok(await settingsHeading.first().isVisible(), 'SettingsScreen header must be visible');
      console.log('  ✓ SettingsScreen opened cleanly with ZERO crashes');

      // Test switching between PROFILE and SETTINGS tabs
      const profileTab = page.locator('button:has-text("PROFILE")');
      const settingsTab = page.locator('button:has-text("SETTINGS")');

      if (await settingsTab.isVisible()) {
        await settingsTab.click();
        await page.waitForTimeout(300);
        console.log('  ✓ Switched to SETTINGS tab smoothly');

        // Toggle Pro / Normal mode
        const normalModeBtn = page.locator('button:has-text("NORMAL"), button:has-text("Normal")');
        if (await normalModeBtn.first().isVisible().catch(() => false)) {
          await normalModeBtn.first().click();
          await page.waitForTimeout(200);
          console.log('  ✓ Instrument Mode toggled without errors');
        }

        await profileTab.click();
        await page.waitForTimeout(300);
        console.log('  ✓ Switched back to PROFILE tab');
      }

      // Close SettingsScreen (Back button)
      const backBtn = page.locator('button[aria-label="Back to Today"]').first();
      await backBtn.waitFor({ state: 'visible', timeout: 5000 });
      await backBtn.click();
      await page.waitForTimeout(400);

      // 3. Daily History Check
      console.log('  → Navigating to Daily History...');
      const histBtn = page.locator('button[data-testid="header-history-btn"]');
      await histBtn.waitFor({ state: 'visible', timeout: 5000 });
      await histBtn.click();
      await page.waitForTimeout(600);

      // Verify ALL DAYS active pill styling
      const allDaysBtn = page.locator('button:has-text("All Days")');
      if (await allDaysBtn.isVisible()) {
        const btnClass = await allDaysBtn.getAttribute('class');
        assert.ok(btnClass.includes('btn-cta'), 'All Days filter button must have .btn-cta active styling');
        console.log('  ✓ All Days tab has unmistakable .btn-cta active pill styling');
      }

      // Verify ZERO emojis in History
      const pageText = await page.evaluate(() => document.body.innerText);
      const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
      const foundEmoji = emojiRegex.test(pageText);
      assert.equal(foundEmoji, false, 'No colorful OS emojis should render in History');
      console.log('  ✓ Zero OS emojis confirmed in HistoryScreen');

      // Check for zero horizontal overflow
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
      assert.equal(scrollWidth, clientWidth, `Page should have 0px horizontal overflow: ${scrollWidth} vs ${clientWidth}`);
      console.log(`  ✓ 0px horizontal overflow confirmed (${scrollWidth}px == ${clientWidth}px)`);

      // Close History
      const histBack = page.locator('button[aria-label="Back to Today"]').first();
      if (await histBack.isVisible({ timeout: 2000 }).catch(() => false)) {
        await histBack.click();
        await page.waitForTimeout(300);
      }

      // Filter real console errors
      const realErrors = consoleErrors.filter(e =>
        !e.includes('ResizeObserver') &&
        !e.includes('Non-passive event') &&
        !e.includes('passive event') &&
        !e.includes('Autofill') &&
        !e.includes('FontFace') &&
        !e.includes('favicon')
      );
      assert.equal(realErrors.length, 0, `Expected 0 console errors, got: ${JSON.stringify(realErrors)}`);
      console.log('  ✓ 0 console errors confirmed');

      await context.close();
    }
  }

  await browser.close();
  console.log('\n======================================================');
  console.log('🎉 ALL WAVE 4.1 AUDIT CHECKS PASSED ACROSS ALL 3 VIEWPORTS & BOTH THEMES!');
  console.log('======================================================');
}

runAudit().catch(err => {
  console.error('\n❌ AUDIT FAILED:', err);
  process.exit(1);
});
