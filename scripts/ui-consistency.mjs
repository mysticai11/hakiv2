import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

/**
 * HAKI UI Consistency Checker (Section 6 / Section 11 Guardrail)
 * Checks:
 *  1. Zero `transition-all` / `transition: all` across ALL of src/
 *  2. Zero raw hex (`#...`), arbitrary px brackets (`[...]px`), or non-token durations
 *     across strictly enforced UI primitives & rebuilt screens.
 */

const SKIP_DIRS = new Set(['node_modules', 'dist', 'android']);

// Files where pixel/SVG export colors or explicit design tokens legitimately live
const RAW_HEX_ALLOWLIST = new Set([
  'src/tokens.css',
  'src/data/shareCard.js',
  'src/data/exercises.js',
  'src/data/native.js',
]);

// Screens & primitives locked under strict token-only enforcement.
// Every rebuilt screen joins this list immediately on completion.
const STRICT_TOKEN_DIRS = ['src/ui/', 'src/dev/'];
const STRICT_TOKEN_FILES = new Set([
  'src/index.css',
  'src/screens/WorkoutScreen.jsx',
  'src/components/workout/ActiveThumbDeck.jsx',
  'src/components/SwipeableSetRow.jsx',
  'src/screens/TodayScreen.jsx',
  'src/screens/BodyScreen.jsx',
  'src/screens/HistoryScreen.jsx',
  'src/screens/SplitScreen.jsx',
  'src/screens/SettingsScreen.jsx',
  'src/components/WorkoutSummaryModal.jsx',
  'src/components/ShareCardModal.jsx',
]);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(js|jsx|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = walk(path.join(ROOT, 'src'));
const errors = [];
const legacySummary = [];

// Add optional `--strict-all` flag to audit entire repo
const strictAll = process.argv.includes('--strict-all');

for (const abs of files) {
  const rel = path.relative(ROOT, abs).replace(/\\/g, '/');
  const content = fs.readFileSync(abs, 'utf8');
  const lines = content.split(/\r?\n/);

  const isStrict =
    strictAll ||
    STRICT_TOKEN_DIRS.some((d) => rel.startsWith(d)) ||
    STRICT_TOKEN_FILES.has(rel);

  let fileHexCount = 0;
  let fileArbPxCount = 0;
  let fileDurCount = 0;

  lines.forEach((line, idx) => {
    const ln = idx + 1;
    // Strip JS comments to avoid false positives in docstrings
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;

    // Rule 1: Never allow `transition-all` or `transition: all` anywhere
    if (/\btransition-all\b|transition\s*:\s*all\b/.test(line)) {
      errors.push(`${rel}:${ln}: [no-transition-all] Disallowed \`transition-all\` / \`transition: all\``);
    }

    // Rule 2: Raw hex outside tokens & SVG/Canvas renderers
    if (!RAW_HEX_ALLOWLIST.has(rel)) {
      const hexMatches = line.match(/#(?:[0-9a-fA-F]{3,8})\b/g);
      if (hexMatches) {
        fileHexCount += hexMatches.length;
        if (isStrict) {
          errors.push(`${rel}:${ln}: [raw-hex] Found ${hexMatches.join(', ')} — use CSS var token`);
        }
      }
    }

    // Rule 3: Arbitrary bracket px classes (e.g. text-[14px], rounded-[26px], p-[13px])
    // Allow min-h-[48px] / h-[48px] / w-[48px] touch floor OR allow standard token classes; enforce in strict files except 48px touch floor & calc/env vars
    if (!RAW_HEX_ALLOWLIST.has(rel)) {
      const arbMatches = line.match(/\[(\d+(?:\.\d+)?px)\]/g);
      if (arbMatches) {
        const nonExempt = arbMatches.filter((m) => m !== '[48px]' && m !== '[44px]');
        if (nonExempt.length > 0) {
          fileArbPxCount += nonExempt.length;
          if (isStrict) {
            errors.push(`${rel}:${ln}: [arbitrary-px] Found ${nonExempt.join(', ')} — use token or 4px scale`);
          }
        }
      }
    }

    // Rule 4: Non-token hardcoded durations (`duration-200`, `duration-[...]`, or inline `123ms` CSS outside tokens)
    if (rel !== 'src/tokens.css') {
      const twDur = line.match(/\bduration-(\d+|\[[^\]]+\])/g);
      if (twDur) {
        fileDurCount += twDur.length;
        if (isStrict) {
          errors.push(`${rel}:${ln}: [non-token-duration] Found ${twDur.join(', ')} — use var(--dur-*)`);
        }
      }
    }

    // Rule 5: Per-label auto-shrink is banned
    if (/\b(minimumScaleFactor|adjustsFontSizeToFitWidth|autoSizeText|AutoSizeText|fitText)\b/.test(line)) {
      errors.push(`${rel}:${ln}: [auto-shrink-banned] Reflow or wrap text instead of auto-shrinking`);
    }

    // Rule 6: Unjustified truncation in UI components & screens
    const isUiOrView =
      rel.startsWith('src/screens/') ||
      rel.startsWith('src/components/') ||
      rel.startsWith('src/ui/');
    if (isUiOrView && /\b(truncate|line-clamp-\d)\b|text-overflow\s*:\s*ellipsis/.test(line)) {
      const prevLine = ln > 1 ? lines[ln - 2] : '';
      if (!/slop-ok:/.test(line) && !/slop-ok:/.test(prevLine)) {
        errors.push(`${rel}:${ln}: [unjustified-truncate] Wrap/reflow text instead of truncating, or document with /* slop-ok: reason */`);
      }
    }
  });

  if (!isStrict && (fileHexCount + fileArbPxCount + fileDurCount > 0)) {
    legacySummary.push({ rel, hex: fileHexCount, arbPx: fileArbPxCount, dur: fileDurCount });
  }
}

console.log(`ui-consistency scanned ${files.length} files (${strictAll ? 'strict-all' : 'strict src/ui + rebuilt screens'}).`);
if (legacySummary.length > 0) {
  console.log(`Legacy files pending Phase 2 rebuild: ${legacySummary.length}`);
}

if (errors.length > 0) {
  console.error(`\n${errors.length} consistency error(s):`);
  errors.forEach((e) => console.error(`  ${e}`));
  process.exit(1);
}

console.log('ui-consistency: PASS (0 errors)');
