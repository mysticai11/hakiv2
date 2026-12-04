/**
 * scripts/audit-ui-truncations-and-boxes.mjs
 * 
 * HAKI Autonomous Playwright DOM Bounding-Box, Truncation & Collision Audit
 * Tests 360x740 and 412x915 viewports across Dark and Light themes and Pro/Normal modes.
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;

function isServerListening(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://localhost:${port}/`, (res) => {
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(800, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function ensurePreviewServer() {
  const online = await isServerListening(PORT);
  if (online) {
    console.log(`✓ Preview server online on port ${PORT}`);
    return null;
  }
  console.log(`Starting Vite preview server on port ${PORT}...`);
  const server = spawn('cmd.exe', ['/c', `npx vite preview --port ${PORT}`], {
    cwd: process.cwd(),
    stdio: 'ignore'
  });
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 250));
    if (await isServerListening(PORT)) {
      console.log(`✓ Preview server online on port ${PORT}`);
      return server;
    }
  }
  throw new Error(`Failed to start preview server on port ${PORT}`);
}

/**
 * DOM Geometry Walker executed in the browser context
 */
async function inspectPageGeometry(page, screenName) {
  return await page.evaluate((screen) => {
    const violations = [];

    // Check 1: Page Horizontal Overflow
    const docWidth = document.documentElement.scrollWidth;
    const winWidth = window.innerWidth;
    if (docWidth > winWidth + 1) {
      violations.push({
        check: 'Check 1: Page Horizontal Overflow',
        screen,
        element: 'document.documentElement',
        details: `scrollWidth (${docWidth}px) > window.innerWidth (${winWidth}px)`
      });
    }

    // Helper: is element visible
    function isVisible(el) {
      if (!el) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }

    // Helper: is inside intentional horizontal carousel / scroll container
    function isInsideHorizontalScroll(el) {
      let p = el.parentElement;
      while (p && p !== document.body) {
        const style = window.getComputedStyle(p);
        if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
          return true;
        }
        p = p.parentElement;
      }
      return false;
    }

    // Check 2: Box Escape / Overflow for .hw-card, .hw-well, [role="dialog"]
    const containers = Array.from(document.querySelectorAll('.hw-card, .hw-well, [role="dialog"]')).filter(isVisible);
    for (const container of containers) {
      const cRect = container.getBoundingClientRect();
      // Inspect direct and nested visible children
      const children = Array.from(container.querySelectorAll('*')).filter(el => {
        if (!isVisible(el)) return false;
        if (isInsideHorizontalScroll(el)) return false;
        // Skip SVG child nodes since their coordinate systems are relative
        if (el instanceof SVGElement) return false;
        return true;
      });

      for (const child of children) {
        const r = child.getBoundingClientRect();
        // Allow 2px tolerance for subpixel rounding / border-box rendering
        if (r.right > cRect.right + 2.5 || r.left < cRect.left - 2.5) {
          // Verify if child has explicit overflow hidden or if it escaped
          const style = window.getComputedStyle(child);
          violations.push({
            check: 'Check 2: Box Escape / Overflow',
            screen,
            element: `<${child.tagName.toLowerCase()} class="${child.className.slice(0, 40)}">`,
            text: (child.innerText || '').slice(0, 30),
            details: `child.right (${Math.round(r.right)}px) > container.right (${Math.round(cRect.right)}px) or child.left (${Math.round(r.left)}px) < container.left (${Math.round(cRect.left)}px)`
          });
          break; // One violation per container is enough signal
        }
      }
    }

    // Check 3: Horizontal Text Truncation
    // Targets visible text-bearing elements outside intentional scroll containers
    const textNodes = Array.from(document.querySelectorAll('button, span, p, h1, h2, h3, h4, label, div')).filter(el => {
      if (!isVisible(el)) return false;
      if (isInsideHorizontalScroll(el)) return false;
      if (el instanceof SVGElement) return false;
      // Must contain direct non-empty text
      const directText = Array.from(el.childNodes)
        .filter(n => n.nodeType === Node.TEXT_NODE)
        .map(n => n.nodeValue.trim())
        .join('');
      return directText.length > 0;
    });

    for (const el of textNodes) {
      const sw = el.scrollWidth;
      const cw = el.clientWidth;
      const style = window.getComputedStyle(el);
      
      // If text-overflow is ellipsis or overflow is hidden and scrollWidth > clientWidth + 2
      if (sw > cw + 2 && (style.overflowX === 'hidden' || style.textOverflow === 'ellipsis' || style.whiteSpace === 'nowrap')) {
        violations.push({
          check: 'Check 3: Horizontal Text Truncation',
          screen,
          element: `<${el.tagName.toLowerCase()} class="${el.className.slice(0, 40)}">`,
          text: (el.innerText || '').slice(0, 40),
          details: `scrollWidth (${sw}px) > clientWidth (${cw}px), text clamped/truncated`
        });
      }
    }

    // Check 4: Vertical Text Clipping
    for (const el of textNodes) {
      const sh = el.scrollHeight;
      const ch = el.clientHeight;
      const style = window.getComputedStyle(el);
      if ((style.overflowY === 'hidden' || style.overflowY === 'clip') && sh > ch + 2) {
        violations.push({
          check: 'Check 4: Vertical Text Clipping',
          screen,
          element: `<${el.tagName.toLowerCase()} class="${el.className.slice(0, 40)}">`,
          text: (el.innerText || '').slice(0, 40),
          details: `scrollHeight (${sh}px) > clientHeight (${ch}px), text clipped vertically`
        });
      }
    }

    // Check 5: SVG <text> clipping
    const svgTexts = Array.from(document.querySelectorAll('svg text')).filter(isVisible);
    for (const textEl of svgTexts) {
      const svg = textEl.ownerSVGElement;
      if (svg) {
        const svgRect = svg.getBoundingClientRect();
        const tRect = textEl.getBoundingClientRect();
        if (tRect.left < svgRect.left - 2 || tRect.right > svgRect.right + 2) {
          violations.push({
            check: 'Check 5: SVG Label Clipping',
            screen,
            element: `<text>${textEl.textContent}</text>`,
            details: `SVG text extends beyond SVG root: left ${Math.round(tRect.left)} vs ${Math.round(svgRect.left)}, right ${Math.round(tRect.right)} vs ${Math.round(svgRect.right)}`
          });
        }
      }
    }

    return violations;
  }, screenName);
}

async function runAudit() {
  console.log('================================================================');
  console.log('🔍 HAKI LIVE HEADLESS PLAYWRIGHT BOUNDING-BOX & TRUNCATION AUDIT');
  console.log('================================================================\n');

  const server = await ensurePreviewServer();

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const matrix = [
    { name: '360x740 · Dark · Pro', width: 360, height: 740, theme: 'dark', mode: 'pro' },
    { name: '360x740 · Light · Normal', width: 360, height: 740, theme: 'light', mode: 'normal' },
    { name: '412x915 · Dark · Pro', width: 412, height: 915, theme: 'dark', mode: 'pro' },
    { name: '412x915 · Light · Normal', width: 412, height: 915, theme: 'light', mode: 'normal' }
  ];

  const allViolations = [];

  for (const cfg of matrix) {
    console.log(`\n▶ Auditing Viewport: ${cfg.name} (${cfg.width}x${cfg.height})`);
    const context = await browser.newContext({ viewport: { width: cfg.width, height: cfg.height } });
    const page = await context.newPage();

    // Seed realistic stress test data with long exercise/food names and high numeric loads
    await page.goto(BASE_URL);
    await page.evaluate(async (cfgData) => {
      localStorage.clear();
      const p = {
        name: 'Alexander Marcus Longname',
        sex: 'female', // test cycle card inclusion
        age: 29,
        heightCm: 182,
        currentWeightKg: 84.5,
        unitPreference: 'kg',
        goal: 'muscle_gain',
        calorieTarget: 2850,
        proteinTargetGrams: 195,
        carbTargetGrams: 320,
        fatTargetGrams: 85,
        dailyBurnTdee: 3100,
        isSetupComplete: true,
        hasCompletedOnboarding: true,
        takesCreatine: true,
        equipmentTier: 'full_gym',
        lastPeriodDate: '2026-11-12',
        cycleLengthDays: 28
      };
      localStorage.setItem('haki_user_profile', JSON.stringify(p));
      localStorage.setItem('haki_preferences', JSON.stringify({ theme: cfgData.theme, proMode: cfgData.mode === 'pro' }));
      localStorage.setItem('haki_theme', cfgData.theme);
      localStorage.setItem('haki_ui_mode', cfgData.mode);

      if (window.__haki_durableStorage) {
        await window.__haki_durableStorage.setKV('haki_user_profile', p);
        await window.__haki_durableStorage.setKV('haki_preferences', { theme: cfgData.theme, proMode: cfgData.mode === 'pro' });
      }

      // Seed stress-test food entries with realistic long food titles
      if (window.__haki_todayService) {
        await window.__haki_todayService.logFood({
          name: 'Chicken Curry Home-Style + 2 Whole Wheat Roti',
          calories: 840,
          protein: 52.5,
          carbs: 88.0,
          fat: 24.5
        });
        await window.__haki_todayService.logFood({
          name: 'Greek Yogurt Bowl with Blueberries, Honey & Almond Butter',
          calories: 460,
          protein: 34.0,
          carbs: 45.0,
          fat: 14.0
        });
        await window.__haki_todayService.setWater(1750);
        await window.__haki_todayService.setSteps(6850);
      }
    }, cfg);

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    // Apply theme & font scale
    await page.evaluate(({ theme, mode }) => {
      document.documentElement.style.fontSize = '16px';
      if (theme === 'light') document.documentElement.classList.add('theme-light');
      else document.documentElement.classList.remove('theme-light');
      if (mode === 'pro') document.documentElement.classList.add('mode-pro');
      else document.documentElement.classList.remove('mode-pro');
    }, cfg);

    await page.waitForTimeout(300);

    // 1. Audit Screen: Today Cockpit
    console.log('   Testing Screen: Today Cockpit');
    let v = await inspectPageGeometry(page, `${cfg.name} · Today`);
    allViolations.push(...v);

    // Test "Why This Number?" Sheet
    const whyBtn = await page.$('button[aria-label="Why this calorie target?"]');
    if (whyBtn) {
      await whyBtn.click();
      await page.waitForTimeout(300);
      v = await inspectPageGeometry(page, `${cfg.name} · Sheet: Why Calorie Target`);
      allViolations.push(...v);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    }

    // 2. Audit Screen: Active Workout Logger (GymScreen)
    console.log('   Testing Screen: Active Workout Logger (Gym)');
    await page.evaluate(async () => {
      if (window.__hakiNavigate) window.__hakiNavigate('gym');
      const workoutLogger = window.__haki_workoutLogger;
      if (workoutLogger) {
        workoutLogger.initSession({
          id: 'test_heavy',
          name: 'Upper Body Hypertrophy Focus A',
          exercises: [
            {
              id: 'seated_smith_press',
              name: 'Seated Smith Machine Overhead Press',
              equipment: 'machine',
              targetRir: 2,
              sets: [
                { setNumber: 1, type: 'W', weightKg: 225.5, reps: 15, isCompleted: true, rir: 2, prevText: '220×10' },
                { setNumber: 2, type: 'W', weightKg: 225.5, reps: 12, isCompleted: false, rir: 1, prevText: '220×10' }
              ]
            },
            {
              id: 'lat_pulldown_single',
              name: 'Single-Arm Cable Lat Pulldown',
              equipment: 'cable',
              targetRir: 1,
              sets: [
                { setNumber: 1, type: 'W', weightKg: 45.0, reps: 12, isCompleted: false, rir: 1, prevText: '42.5×12' }
              ]
            }
          ]
        });
      }
    });
    await page.waitForTimeout(400);
    v = await inspectPageGeometry(page, `${cfg.name} · GymScreen`);
    allViolations.push(...v);

    // 3. Audit Screen: Nutrition Diary
    console.log('   Testing Screen: Nutrition Diary');
    await page.evaluate(() => window.__hakiNavigate && window.__hakiNavigate('nutrition'));
    await page.waitForTimeout(400);
    v = await inspectPageGeometry(page, `${cfg.name} · NutritionScreen`);
    allViolations.push(...v);

    // 4. Audit Screen: Progress Lab (STR, VOL, INT, BODY, FCST)
    console.log('   Testing Screen: Progress Lab');
    await page.evaluate(() => window.__hakiNavigate && window.__hakiNavigate('progress'));
    await page.waitForTimeout(400);
    v = await inspectPageGeometry(page, `${cfg.name} · ProgressScreen (Default)`);
    allViolations.push(...v);

    // Click Volume tab (Radar SVG)
    const volTab = await page.$('button:has-text("VOL"), button:has-text("Volume")');
    if (volTab) {
      await volTab.click();
      await page.waitForTimeout(300);
      v = await inspectPageGeometry(page, `${cfg.name} · ProgressScreen (VOL Radar)`);
      allViolations.push(...v);
    }

    // 5. Audit Screen: Calendar Screen (WORKOUT & CYCLE tabs)
    console.log('   Testing Screen: Calendar Screen');
    await page.evaluate(() => window.__hakiNavigate && window.__hakiNavigate('calendar'));
    await page.waitForTimeout(400);
    v = await inspectPageGeometry(page, `${cfg.name} · CalendarScreen (Workout)`);
    allViolations.push(...v);

    const cycleTab = await page.$('button:has-text("CYCLE")');
    if (cycleTab) {
      await cycleTab.click();
      await page.waitForTimeout(300);
      v = await inspectPageGeometry(page, `${cfg.name} · CalendarScreen (Cycle)`);
      allViolations.push(...v);
    }

    // 6. Audit Screen: Workout History
    console.log('   Testing Screen: Workout History');
    await page.evaluate(() => window.__hakiNavigate && window.__hakiNavigate('history'));
    await page.waitForTimeout(400);
    v = await inspectPageGeometry(page, `${cfg.name} · HistoryScreen`);
    allViolations.push(...v);

    // 7. Audit Screen: Settings Screen
    console.log('   Testing Screen: Settings Screen');
    await page.evaluate(() => window.__hakiNavigate && window.__hakiNavigate('settings'));
    await page.waitForTimeout(400);
    v = await inspectPageGeometry(page, `${cfg.name} · SettingsScreen`);
    allViolations.push(...v);

    await context.close();
  }

  await browser.close();
  if (server) server.kill();

  console.log('\n================================================================');
  console.log(`AUDIT RESULTS: ${allViolations.length} VIOLATIONS DETECTED`);
  console.log('================================================================');

  if (allViolations.length > 0) {
    allViolations.forEach((v, idx) => {
      console.log(`\n[#${idx + 1}] ${v.check} on "${v.screen}"`);
      console.log(`    Element: ${v.element}`);
      if (v.text) console.log(`    Text: "${v.text}"`);
      console.log(`    Details: ${v.details}`);
    });
    process.exit(1);
  } else {
    console.log('\n✨ ZERO VIOLATIONS! All screens and viewports have perfect containment, 0 clipping, and 0 overflow.');
    process.exit(0);
  }
}

runAudit().catch(err => {
  console.error('\n❌ Fatal Audit Error:', err);
  process.exit(1);
});
