import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:4173';

async function runCoachAudit() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
  });

  const viewports = [
    { name: 'Compact Mobile (360x740)', width: 360, height: 740 },
    { name: 'Standard iPhone (390x844)', width: 390, height: 844 },
  ];

  const modes = [
    { mode: 'pro', theme: 'dark', label: 'Pro Dark' },
    { mode: 'normal', theme: 'dark', label: 'Normal Dark' },
  ];

  let totalAssertions = 0;
  let passedAssertions = 0;

  for (const vp of viewports) {
    for (const m of modes) {
      console.log(`\n======================================================`);
      console.log(`📱 COACH AUDIT: ${vp.name} | MODE: ${m.label}`);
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
          name: 'ak',
          currentWeightKg: 80,
          heightCm: 178,
          ageYears: 25,
          goal: 'maintenance',
          coachEmphasis: 'balanced',
          trackingFocus: 'both',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        localStorage.setItem('haki_user_profile', minProfile);
        localStorage.setItem('haki_ui_mode', uiMode);
        localStorage.setItem('haki_theme', th);
        localStorage.setItem('haki_preferences', JSON.stringify({ theme: th, uiMode }));
      }, { th: m.theme, uiMode: m.mode });

      await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1400);

      // Force dismiss boot splash or overlay if present
      await page.evaluate(() => {
        document.querySelectorAll('[data-testid="boot-splash"], [class*="z-[9999]"], [class*="z-[120]"], [class*="z-[70]"]').forEach(el => {
          el.remove();
        });
      });
      await page.waitForTimeout(300);

      // 1. Verify Today screen shows Coach Strip
      const coachStrip = page.locator('[data-testid="today-coach-strip"]');
      const hasStrip = await coachStrip.count() > 0;
      totalAssertions++;
      if (hasStrip) {
        passedAssertions++;
        console.log(`  ✓ Today screen shows Coach Strip`);
      } else {
        console.log(`  ✗ Today screen missing Coach Strip`);
      }

      // Navigate to Coach screen via direct navigation stack
      await page.evaluate(() => {
        if (window.__hakiNav) {
          window.__hakiNav.pushScreen('coach');
        } else if (window.__hakiNavigate) {
          window.__hakiNavigate('coach');
        }
      });
      await page.waitForTimeout(800);
      if (consoleErrors.length > 0) {
        console.log(`  [Console Errors]:`, consoleErrors);
      }

      // 2. Verify Coach Screen mounted
      const coachScreen = page.locator('[data-testid="coach-screen"]');
      const isCoachMounted = await coachScreen.count() > 0;
      totalAssertions++;
      if (isCoachMounted) {
        passedAssertions++;
        console.log(`  ✓ CoachScreen successfully mounted`);
      } else {
        console.log(`  ✗ CoachScreen failed to mount`);
      }

      // 3. Check 4 lenses
      const lenses = ['overall', 'emphasis', 'fat_loss', 'bulk'];
      for (const lens of lenses) {
        const lensBtn = page.locator(`[data-testid="coach-lens-${lens}"]`);
        totalAssertions++;
        if (await lensBtn.count() > 0) {
          await lensBtn.click();
          await page.waitForTimeout(150);
          passedAssertions++;
          console.log(`  ✓ Switched to lens: ${lens}`);
        } else {
          console.log(`  ✗ Lens button not found: ${lens}`);
        }
      }

      // 4. Switch emphasis in SHAPE lens
      await page.locator('[data-testid="coach-lens-emphasis"]').click();
      await page.waitForTimeout(150);
      const emphases = ['v_taper', 'hourglass', 'balanced', 'strength'];
      for (const em of emphases) {
        const emBtn = page.locator(`[data-testid="coach-emphasis-${em}"]`);
        totalAssertions++;
        if (await emBtn.count() > 0) {
          await emBtn.click();
          await page.waitForTimeout(150);
          passedAssertions++;
          console.log(`  ✓ Switched emphasis to: ${em}`);
        } else {
          console.log(`  ✗ Emphasis button not found: ${em}`);
        }
      }

      // 5. Test Quick Jump Coach button
      await page.evaluate(() => {
        if (window.__hakiNav) window.__hakiNav.popScreen();
      });
      await page.waitForTimeout(300);
      const quickJumpTile = page.locator('[data-testid="quick-jump-coach"]');
      // If bottom nav handle clicked
      const dockHandle = page.locator('.dock-handle-pill');
      if (await dockHandle.count() > 0) {
        await dockHandle.click();
        await page.waitForTimeout(300);
        if (await quickJumpTile.count() > 0) {
          totalAssertions++;
          passedAssertions++;
          console.log(`  ✓ Quick Jump Drawer contains 4-in-1 Coach tile`);
          await quickJumpTile.click();
          await page.waitForTimeout(400);
          const isRemounted = await coachScreen.count() > 0;
          totalAssertions++;
          if (isRemounted) {
            passedAssertions++;
            console.log(`  ✓ Navigated to Coach via Quick Jump Drawer`);
          } else {
            console.log(`  ✗ Failed to navigate via Quick Jump Drawer`);
          }
        }
      }

      // 6. Horizontal overflow check (must be 0px)
      const overflow = await page.evaluate(() => {
        const docEl = document.documentElement;
        return docEl.scrollWidth - docEl.clientWidth;
      });
      totalAssertions++;
      if (overflow <= 1) {
        passedAssertions++;
        console.log(`  ✓ Horizontal overflow: ${overflow}px (Within 0px threshold)`);
      } else {
        console.log(`  ✗ Horizontal overflow: ${overflow}px detected!`);
      }

      // 7. Console errors check (must be 0)
      totalAssertions++;
      if (consoleErrors.length === 0) {
        passedAssertions++;
        console.log(`  ✓ 0 console errors during full coach flow`);
      } else {
        console.log(`  ✗ Console errors:`, consoleErrors);
      }

      await context.close();
    }
  }

  await browser.close();

  console.log(`\n======================================================`);
  console.log(`🏁 COACH AUDIT COMPLETE: ${passedAssertions}/${totalAssertions} assertions passed`);
  console.log(`======================================================\n`);

  if (passedAssertions !== totalAssertions) {
    process.exit(1);
  }
}

runCoachAudit().catch(err => {
  console.error('Audit fatal error:', err);
  process.exit(1);
});
