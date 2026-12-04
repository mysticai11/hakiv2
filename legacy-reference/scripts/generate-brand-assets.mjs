import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(import.meta.dirname, '..');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const DENSITIES = [
  { name: 'mdpi', size: 108, legacySize: 48 },
  { name: 'hdpi', size: 162, legacySize: 72 },
  { name: 'xhdpi', size: 216, legacySize: 96 },
  { name: 'xxhdpi', size: 324, legacySize: 144 },
  { name: 'xxxhdpi', size: 432, legacySize: 192 },
];

const SPLASH_SPECS = [
  { rel: 'drawable/splash.png', w: 480, h: 320 },
  { rel: 'drawable-port-mdpi/splash.png', w: 320, h: 480 },
  { rel: 'drawable-port-hdpi/splash.png', w: 480, h: 800 },
  { rel: 'drawable-port-xhdpi/splash.png', w: 720, h: 1280 },
  { rel: 'drawable-port-xxhdpi/splash.png', w: 960, h: 1600 },
  { rel: 'drawable-port-xxxhdpi/splash.png', w: 1280, h: 1920 },
  { rel: 'drawable-land-mdpi/splash.png', w: 480, h: 320 },
  { rel: 'drawable-land-hdpi/splash.png', w: 800, h: 480 },
  { rel: 'drawable-land-xhdpi/splash.png', w: 1280, h: 720 },
  { rel: 'drawable-land-xxhdpi/splash.png', w: 1600, h: 960 },
  { rel: 'drawable-land-xxxhdpi/splash.png', w: 1920, h: 1280 },
];

async function generateAll() {
  const launchOpts = { headless: true, args: ['--no-sandbox', '--disable-gpu'] };
  if (fs.existsSync(CHROME_PATH)) launchOpts.executablePath = CHROME_PATH;
  const browser = await chromium.launch(launchOpts);
  const page = await browser.newPage();

  const outputs = await page.evaluate(
    ({ densities, splashSpecs }) => {
      function drawHakiMark(ctx, cx, cy, boxSize, mode = 'color') {
        const s = boxSize / 64;
        const ox = cx - 32 * s;
        const oy = cy - 32 * s;
        const plateColor = mode === 'mono' ? 'rgba(255, 255, 255, 0.62)' : '#8E939E';
        const pillarColor = mode === 'mono' ? '#FFFFFF' : '#ECECEF';
        const barColor = mode === 'mono' ? '#FFFFFF' : '#FF5533';

        ctx.fillStyle = plateColor;
        ctx.beginPath();
        ctx.roundRect(ox + 5 * s, oy + 19 * s, 5 * s, 26 * s, 2 * s);
        ctx.roundRect(ox + 54 * s, oy + 19 * s, 5 * s, 26 * s, 2 * s);
        ctx.fill();

        ctx.fillStyle = pillarColor;
        ctx.beginPath();
        ctx.roundRect(ox + 13 * s, oy + 10 * s, 10 * s, 44 * s, 2.5 * s);
        ctx.roundRect(ox + 41 * s, oy + 10 * s, 10 * s, 44 * s, 2.5 * s);
        ctx.fill();

        ctx.fillStyle = barColor;
        ctx.beginPath();
        ctx.roundRect(ox + 25 * s, oy + 28 * s, 14 * s, 8 * s, 2 * s);
        ctx.fill();
      }

      const web = {};

      // favicon.png (48x48 rounded badge)
      {
        const c = document.createElement('canvas');
        c.width = 48;
        c.height = 48;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#0A0B0E';
        ctx.beginPath();
        ctx.roundRect(0.75, 0.75, 46.5, 46.5, 10.5);
        ctx.fill();
        ctx.strokeStyle = '#22252D';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        drawHakiMark(ctx, 24, 24, 36, 'color');
        web['favicon.png'] = c.toDataURL('image/png');
      }

      // apple-touch-icon.png (180x180 full-bleed opaque tile)
      {
        const c = document.createElement('canvas');
        c.width = 180;
        c.height = 180;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#0A0B0E';
        ctx.fillRect(0, 0, 180, 180);
        drawHakiMark(ctx, 90, 90, Math.round(180 * 0.73), 'color');
        web['apple-touch-icon.png'] = c.toDataURL('image/png');
      }

      // PWA 192 & 512 (full-bleed opaque #0A0B0E, mark ~60% safe zone for any + maskable)
      for (const dim of [192, 512]) {
        const c = document.createElement('canvas');
        c.width = dim;
        c.height = dim;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#0A0B0E';
        ctx.fillRect(0, 0, dim, dim);
        drawHakiMark(ctx, dim / 2, dim / 2, Math.round(dim * 0.68), 'color');
        web[`icon-${dim}.png`] = c.toDataURL('image/png');
      }

      const mipmaps = {};
      for (const d of densities) {
        const out = {};

        // 1. Adaptive foreground (54/64 * boxSize fits cleanly inside 66/108 safe zone)
        {
          const c = document.createElement('canvas');
          c.width = d.size;
          c.height = d.size;
          const ctx = c.getContext('2d');
          drawHakiMark(ctx, d.size / 2, d.size / 2, Math.round(d.size * 0.54), 'color');
          out.foreground = c.toDataURL('image/png');
        }

        // 2. Monochrome adaptive foreground (Android 13+ themed icons)
        {
          const c = document.createElement('canvas');
          c.width = d.size;
          c.height = d.size;
          const ctx = c.getContext('2d');
          drawHakiMark(ctx, d.size / 2, d.size / 2, Math.round(d.size * 0.54), 'mono');
          out.monochrome = c.toDataURL('image/png');
        }

        // 3. Legacy square squircle icon
        {
          const c = document.createElement('canvas');
          c.width = d.legacySize;
          c.height = d.legacySize;
          const ctx = c.getContext('2d');
          const inset = Math.max(0.5, d.legacySize * 0.015);
          const r = Math.round(d.legacySize * 0.22);
          ctx.fillStyle = '#0A0B0E';
          ctx.beginPath();
          ctx.roundRect(inset, inset, d.legacySize - inset * 2, d.legacySize - inset * 2, r);
          ctx.fill();
          ctx.strokeStyle = '#22252D';
          ctx.lineWidth = Math.max(1, d.legacySize * 0.025);
          ctx.stroke();
          drawHakiMark(ctx, d.legacySize / 2, d.legacySize / 2, Math.round(d.legacySize * 0.78), 'color');
          out.legacy = c.toDataURL('image/png');
        }

        // 4. Legacy round icon
        {
          const c = document.createElement('canvas');
          c.width = d.legacySize;
          c.height = d.legacySize;
          const ctx = c.getContext('2d');
          const inset = Math.max(0.5, d.legacySize * 0.015);
          ctx.fillStyle = '#0A0B0E';
          ctx.beginPath();
          ctx.arc(d.legacySize / 2, d.legacySize / 2, d.legacySize / 2 - inset, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#22252D';
          ctx.lineWidth = Math.max(1, d.legacySize * 0.025);
          ctx.stroke();
          drawHakiMark(ctx, d.legacySize / 2, d.legacySize / 2, Math.round(d.legacySize * 0.72), 'color');
          out.round = c.toDataURL('image/png');
        }

        mipmaps[d.name] = out;
      }

      const splashes = {};
      for (const spec of splashSpecs) {
        const c = document.createElement('canvas');
        c.width = spec.w;
        c.height = spec.h;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#050608';
        ctx.fillRect(0, 0, spec.w, spec.h);
        const minSide = Math.min(spec.w, spec.h);
        const markSize = Math.round(minSide * 0.22);
        drawHakiMark(ctx, spec.w / 2, spec.h / 2 - Math.round(minSide * 0.02), markSize, 'color');
        splashes[spec.rel] = c.toDataURL('image/png');
      }

      return { web, mipmaps, splashes };
    },
    { densities: DENSITIES, splashSpecs: SPLASH_SPECS }
  );

  for (const [filename, dataUri] of Object.entries(outputs.web)) {
    fs.writeFileSync(path.join(ROOT, 'public', filename), Buffer.from(dataUri.split(',')[1], 'base64'));
  }

  const resBase = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
  for (const d of DENSITIES) {
    const dir = path.join(resBase, `mipmap-${d.name}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), Buffer.from(outputs.mipmaps[d.name].foreground.split(',')[1], 'base64'));
    fs.writeFileSync(path.join(dir, 'ic_launcher_monochrome.png'), Buffer.from(outputs.mipmaps[d.name].monochrome.split(',')[1], 'base64'));
    fs.writeFileSync(path.join(dir, 'ic_launcher.png'), Buffer.from(outputs.mipmaps[d.name].legacy.split(',')[1], 'base64'));
    fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), Buffer.from(outputs.mipmaps[d.name].round.split(',')[1], 'base64'));
  }

  for (const [relPath, dataUri] of Object.entries(outputs.splashes)) {
    const target = path.join(resBase, relPath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, Buffer.from(dataUri.split(',')[1], 'base64'));
  }

  await browser.close();
  console.log(`Generated ${Object.keys(outputs.web).length} web icons, ${DENSITIES.length * 4} mipmaps, and ${SPLASH_SPECS.length} Android splashes.`);
}

generateAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
