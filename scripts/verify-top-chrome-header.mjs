import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:4173';

async function runHeaderAudit() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
  });

  const viewports = [
    { name: 'Compact Mobile (360x740)', width: 360, height: 740 },
    { name: 'Large Mobile (430x932)', width: 430, height: 932 }
  ];

  const modes = [
    { mode: 'pro', theme: 'dark', label: 'Pro Dark (Braun / Leica)' },
    { mode: 'pro', theme: 'light', label: 'Pro Light (Teenage Engineering)' },
    { mode: 'normal', theme: 'dark', label: 'Normal Dark (iOS 26 Obsidian)' },
    { mode: 'normal', theme: 'light', label: 'Normal Light (iOS 26 Snow)' }
  ];

  let totalTests = 0;
  let passedTests = 0;

  for (const vp of viewports) {
    for (const m of modes) {
      console.log(`\n======================================================`);
      console.log(`📱 AUDIT: ${vp.name} | MODE: ${m.label}`);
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

      await page.addInitScript(({ th, uiMode }) => {
        const minProfile = JSON.stringify({
          isSetupComplete: true,
          hasCompletedOnboarding: true,
          name: 'ak', // test auto-formatting to 'AK'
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
          avatarMode: 'monogram',
          avatarRing: 'ember',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        localStorage.setItem('haki_user_profile', minProfile);
        localStorage.setItem('haki_ui_mode', uiMode);
        localStorage.setItem('haki_preferences', JSON.stringify({ theme: th, uiMode }));
        localStorage.setItem('haki_theme', th);
      }, { th: m.theme, uiMode: m.mode });

      await page.goto(BASE_URL);
      await page.waitForTimeout(1400);

      // Dismiss splash if present
      await page.evaluate(() => {
        document.querySelectorAll('[class*="z-\\[120\\]"]').forEach(el => {
          el.style.display = 'none';
        });
      });
      await page.waitForTimeout(200);

      // Check header element presence & geometry
      console.log('  → Checking .top-chrome structure and sizing...');
      const headerStats = await page.evaluate(() => {
        const header = document.querySelector('header.top-chrome');
        const profileBtn = document.querySelector('button[data-testid="header-profile-btn"]');
        const legacyProfilePill = document.querySelector('[data-testid="header-profile-pill"]');
        const cluster = document.querySelector('.top-action-cluster');
        const calBtn = document.querySelector('button[data-testid="header-calendar-btn"]');
        const legacyCalPill = document.querySelector('[data-testid="header-calendar-pill"]');
        const historyBtn = document.querySelector('button[data-testid="header-history-btn"]');
        const sep = document.querySelector('.top-cluster-sep');
        const avatarFrame = document.querySelector('.avatar-hardware-frame');

        return {
          hasHeader: !!header,
          hasProfileBtn: !!profileBtn,
          hasLegacyProfilePill: !!legacyProfilePill,
          hasCluster: !!cluster,
          hasCalBtn: !!calBtn,
          hasLegacyCalPill: !!legacyCalPill,
          hasHistoryBtn: !!historyBtn,
          hasSep: !!sep,
          hasAvatarFrame: !!avatarFrame,
          profileBtnHeight: profileBtn ? profileBtn.getBoundingClientRect().height : 0,
          clusterHeight: cluster ? cluster.getBoundingClientRect().height : 0,
          nameText: profileBtn ? profileBtn.innerText : '',
          isOverflowing: document.documentElement.scrollWidth > window.innerWidth
        };
      });

      assert(headerStats.hasHeader, 'Top chrome header must be present on Today screen');
      assert(headerStats.hasProfileBtn, 'Profile button [data-testid="header-profile-btn"] must be present');
      assert(headerStats.hasLegacyProfilePill, 'Legacy profile pill [data-testid="header-profile-pill"] must be retained for contract tests');
      assert(headerStats.hasCluster, 'Twin-keycap telemetry cluster .top-action-cluster must be present');
      assert(headerStats.hasCalBtn, 'Calendar button [data-testid="header-calendar-btn"] must be present');
      assert(headerStats.hasLegacyCalPill, 'Legacy calendar pill [data-testid="header-calendar-pill"] must be retained');
      assert(headerStats.hasHistoryBtn, 'History button [data-testid="header-history-btn"] must be present');
      assert(headerStats.hasSep, 'Divider .top-cluster-sep must be present');
      assert(headerStats.profileBtnHeight >= 44, `Profile button touch target min-height must be >= 44px, got ${headerStats.profileBtnHeight}`);
      assert.equal(headerStats.clusterHeight, 40, `Cluster height must be exactly 40px, got ${headerStats.clusterHeight}`);
      assert(headerStats.nameText.includes('AK'), `Display name "ak" must auto-format to "AK", found: ${headerStats.nameText}`);
      assert(!headerStats.isOverflowing, 'Header must not cause horizontal viewport overflow');
      console.log('    ✓ Geometry, contracts, and auto-formatting verified');
      totalTests += 10;
      passedTests += 10;

      // Check mode-specific styling (Pro vs Normal)
      const styling = await page.evaluate(() => {
        const cluster = document.querySelector('.top-action-cluster');
        const calBtn = document.querySelector('button[data-testid="header-calendar-btn"]');
        const avatar = document.querySelector('.avatar-hardware-frame > div');
        const clusterStyle = window.getComputedStyle(cluster);
        const calBtnStyle = window.getComputedStyle(calBtn);
        const avatarStyle = avatar ? window.getComputedStyle(avatar) : null;
        return {
          clusterRadius: clusterStyle.borderRadius,
          calBtnRadius: calBtnStyle.borderRadius,
          avatarRadius: avatarStyle ? avatarStyle.borderRadius : null,
          avatarBoxShadow: avatarStyle ? avatarStyle.boxShadow : null
        };
      });

      if (m.mode === 'pro') {
        assert(styling.clusterRadius.includes('13px'), `Pro mode cluster radius should be 13px, got ${styling.clusterRadius}`);
        assert(styling.calBtnRadius.includes('9px'), `Pro mode keycap radius should be 9px, got ${styling.calBtnRadius}`);
        assert(styling.avatarRadius.includes('12px'), `Pro mode avatar radius should be 12px squircle, got ${styling.avatarRadius}`);
        assert(styling.avatarBoxShadow && styling.avatarBoxShadow !== 'none', 'Pro mode avatar must have crisp double-bezel ring box-shadow');
      } else {
        assert(parseFloat(styling.clusterRadius) > 20, `Normal mode cluster radius should be pill (>20px), got ${styling.clusterRadius}`);
        assert(parseFloat(styling.calBtnRadius) > 20, `Normal mode keycap radius should be pill (>20px), got ${styling.calBtnRadius}`);
        assert(
          styling.avatarRadius.includes('999px') ||
          styling.avatarRadius.includes('9999px') ||
          styling.avatarRadius.includes('50%') ||
          parseFloat(styling.avatarRadius) >= 19,
          `Normal mode avatar radius should be circular, got ${styling.avatarRadius}`
        );
      }
      console.log(`    ✓ ${m.mode.toUpperCase()} mode geometry verified: cluster=${styling.clusterRadius}, avatar=${styling.avatarRadius}`);
      totalTests += 3;
      passedTests += 3;

      // Test navigation: Profile -> Settings -> Back
      console.log('  → Testing navigation to Settings via profile button...');
      await page.click('button[data-testid="header-profile-btn"]');
      await page.waitForTimeout(400);
      const isSettingsOpen = await page.evaluate(() => {
        return !!document.querySelector('[data-testid="athlete-profile-card"]') ||
               document.body.innerText.includes('PROFILE') ||
               document.body.innerText.includes('SETTINGS');
      });
      assert(isSettingsOpen, 'Clicking profile button must open SettingsScreen');
      await page.click('button[aria-label="Back to Today"]');
      await page.waitForTimeout(400);
      console.log('    ✓ Settings opened and returned cleanly');
      totalTests += 1;
      passedTests += 1;

      // Test navigation: Calendar -> Back
      console.log('  → Testing navigation to Calendar via calendar button...');
      await page.click('button[data-testid="header-calendar-btn"]');
      await page.waitForTimeout(400);
      const isCalendarOpen = await page.evaluate(() => {
        return document.body.innerText.includes('CONSISTENCY') ||
               document.body.innerText.includes('CALENDAR') ||
               document.body.innerText.includes('WORKOUT CALENDAR');
      });
      assert(isCalendarOpen, 'Clicking calendar button must open CalendarScreen');
      await page.click('button[aria-label="Back to Today"]');
      await page.waitForTimeout(400);
      console.log('    ✓ Calendar opened and returned cleanly');
      totalTests += 1;
      passedTests += 1;

      // Test navigation: History -> Back
      console.log('  → Testing navigation to Daily History via history button...');
      await page.click('button[data-testid="header-history-btn"]');
      await page.waitForTimeout(400);
      const isHistoryOpen = await page.evaluate(() => {
        return document.body.innerText.includes('DAILY HISTORY') ||
               document.body.innerText.includes('HISTORY') ||
               document.body.innerText.includes('ALL DAYS');
      });
      assert(isHistoryOpen, 'Clicking history button must open HistoryScreen');
      await page.click('button[aria-label="Back to Today"]');
      await page.waitForTimeout(400);
      console.log('    ✓ Daily History opened and returned cleanly');
      totalTests += 1;
      passedTests += 1;

      // Check console errors
      assert.equal(consoleErrors.length, 0, `Zero console errors expected, found: ${consoleErrors.join('; ')}`);

      await context.close();
    }
  }

  await browser.close();
  console.log(`\n======================================================`);
  console.log(`🏆 ALL ${passedTests}/${totalTests} TOP-CHROME HEADER INVARIANTS PASSED!`);
  console.log(`======================================================`);
}

runHeaderAudit().catch(err => {
  console.error('\n❌ HEADER AUDIT FAILED:', err);
  process.exit(1);
});
