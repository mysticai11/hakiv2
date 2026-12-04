import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/singh/AppData/Local/Programs/Antigravity IDE/resources/app/node_modules/playwright');
import fs from 'node:fs';
import path from 'node:path';

const DENSITIES = [
  { name: 'mdpi', size: 108, legacySize: 48 },
  { name: 'hdpi', size: 162, legacySize: 72 },
  { name: 'xhdpi', size: 216, legacySize: 96 },
  { name: 'xxhdpi', size: 324, legacySize: 144 },
  { name: 'xxxhdpi', size: 432, legacySize: 192 }
];

async function generateAll() {
  const browser = await chromium.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    args: ['--no-sandbox', '--disable-gpu']
  });
  const page = await browser.newPage();
  const emblemB64 = fs.readFileSync('temp-emblem-tight.png').toString('base64');
  
  const results = await page.evaluate(async ({ emblemUri, densities }) => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const out = {};
        const emblemW = img.width;
        const emblemH = img.height;
        const aspect = emblemW / emblemH;

        for (const density of densities) {
          const { name, size, legacySize } = density;
          out[name] = {};

          // --- 1. ADAPTIVE FOREGROUND (size x size, safe zone ~61.1% = 66/108) ---
          const fgCanvas = document.createElement('canvas');
          fgCanvas.width = size;
          fgCanvas.height = size;
          const fgCtx = fgCanvas.getContext('2d');
          fgCtx.imageSmoothingEnabled = true;
          fgCtx.imageSmoothingQuality = 'high';

          // Safe zone: diameter 66/108 of canvas size
          const safeZoneDim = Math.round(size * (66 / 108));
          let drawW = safeZoneDim;
          let drawH = Math.round(drawW / aspect);
          if (drawH > safeZoneDim) {
            drawH = safeZoneDim;
            drawW = Math.round(drawH * aspect);
          }
          const posX = Math.round((size - drawW) / 2);
          const posY = Math.round((size - drawH) / 2);

          fgCtx.drawImage(img, 0, 0, emblemW, emblemH, posX, posY, drawW, drawH);
          out[name].foreground = fgCanvas.toDataURL('image/png');

          // --- 2. MONOCHROME FOREGROUND (for Android 13+ themed icons) ---
          const monoCanvas = document.createElement('canvas');
          monoCanvas.width = size;
          monoCanvas.height = size;
          const monoCtx = monoCanvas.getContext('2d');
          monoCtx.imageSmoothingEnabled = true;
          monoCtx.imageSmoothingQuality = 'high';

          // Draw the same emblem, then convert non-transparent pixels to white with preserved alpha/contrast
          monoCtx.drawImage(img, 0, 0, emblemW, emblemH, posX, posY, drawW, drawH);
          const monoImgData = monoCtx.getImageData(0, 0, size, size);
          const mData = monoImgData.data;
          for (let i = 0; i < mData.length; i += 4) {
            const a = mData[i + 3];
            if (a > 10) {
              const r = mData[i], g = mData[i + 1], b = mData[i + 2];
              // Luminance
              const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
              // Set pure white RGB, with alpha scaled by luminance to preserve armor facets and details
              mData[i] = 255;
              mData[i + 1] = 255;
              mData[i + 2] = 255;
              // Boost contrast for clear Material You glyph rendering
              const alphaScale = Math.min(1, Math.max(0.18, Math.pow(lum, 0.75)));
              mData[i + 3] = Math.round(a * alphaScale);
            }
          }
          monoCtx.putImageData(monoImgData, 0, 0);
          out[name].monochrome = monoCanvas.toDataURL('image/png');

          // --- 3. LEGACY SQUARE ICON (legacySize x legacySize, #050506 background) ---
          const legCanvas = document.createElement('canvas');
          legCanvas.width = legacySize;
          legCanvas.height = legacySize;
          const legCtx = legCanvas.getContext('2d');
          legCtx.imageSmoothingEnabled = true;
          legCtx.imageSmoothingQuality = 'high';

          // Draw squircle/rounded rect #050506 background with subtle radius
          const r = Math.round(legacySize * 0.22);
          legCtx.fillStyle = '#050506';
          legCtx.beginPath();
          legCtx.roundRect(0, 0, legacySize, legacySize, r);
          legCtx.fill();

          // Draw emblem centered (~72% of canvas)
          const legZoneDim = Math.round(legacySize * 0.72);
          let legW = legZoneDim;
          let legH = Math.round(legW / aspect);
          if (legH > legZoneDim) {
            legH = legZoneDim;
            legW = Math.round(legH * aspect);
          }
          const legX = Math.round((legacySize - legW) / 2);
          const legY = Math.round((legacySize - legH) / 2);
          legCtx.drawImage(img, 0, 0, emblemW, emblemH, legX, legY, legW, legH);
          out[name].legacy = legCanvas.toDataURL('image/png');

          // --- 4. LEGACY ROUND ICON (legacySize x legacySize, circular #050506) ---
          const rndCanvas = document.createElement('canvas');
          rndCanvas.width = legacySize;
          rndCanvas.height = legacySize;
          const rndCtx = rndCanvas.getContext('2d');
          rndCtx.imageSmoothingEnabled = true;
          rndCtx.imageSmoothingQuality = 'high';

          // Circular mask
          rndCtx.fillStyle = '#050506';
          rndCtx.beginPath();
          rndCtx.arc(legacySize / 2, legacySize / 2, legacySize / 2, 0, Math.PI * 2);
          rndCtx.fill();

          // Center emblem inside circle (~66% of diameter)
          const rndZoneDim = Math.round(legacySize * 0.66);
          let rndW = rndZoneDim;
          let rndH = Math.round(rndW / aspect);
          if (rndH > rndZoneDim) {
            rndH = rndZoneDim;
            rndW = Math.round(rndH * aspect);
          }
          const rndX = Math.round((legacySize - rndW) / 2);
          const rndY = Math.round((legacySize - rndH) / 2);
          rndCtx.drawImage(img, 0, 0, emblemW, emblemH, rndX, rndY, rndW, rndH);
          out[name].round = rndCanvas.toDataURL('image/png');
        }

        resolve(out);
      };
      img.src = 'data:image/png;base64,' + emblemUri;
    });
  }, { emblemUri: emblemB64, densities: DENSITIES });

  // Save all files to android/app/src/main/res/mipmap-<density>/
  const baseResDir = path.resolve('android/app/src/main/res');

  for (const d of DENSITIES) {
    const dir = path.join(baseResDir, `mipmap-${d.name}`);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    // 1. Foreground
    const fgBuf = Buffer.from(results[d.name].foreground.split(',')[1], 'base64');
    fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), fgBuf);

    // 2. Monochrome
    const monoBuf = Buffer.from(results[d.name].monochrome.split(',')[1], 'base64');
    fs.writeFileSync(path.join(dir, 'ic_launcher_monochrome.png'), monoBuf);

    // 3. Legacy ic_launcher
    const legBuf = Buffer.from(results[d.name].legacy.split(',')[1], 'base64');
    fs.writeFileSync(path.join(dir, 'ic_launcher.png'), legBuf);

    // 4. Legacy ic_launcher_round
    const rndBuf = Buffer.from(results[d.name].round.split(',')[1], 'base64');
    fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), rndBuf);

    console.log(`✓ Generated all mipmaps for ${d.name} (FG: ${d.size}x${d.size}, Legacy: ${d.legacySize}x${d.legacySize})`);
  }

  await browser.close();
}

generateAll().catch(console.error);
