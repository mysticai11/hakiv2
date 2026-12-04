// scripts/lint-coach-kb.mjs
import fs from 'node:fs';
import path from 'node:path';
import { SCIENCE_KB } from '../src/backend/engines/coach/science/scienceKb.js';
import { ALLOWED_PREDICATE_KEYS } from '../src/backend/engines/coach/science/predicates.js';

const BANNED_PHRASES = [
  /\bproven\b/i,
  /\bscientifically proven\b/i,
  /\balways builds\b/i,
  /\bguaranteed\b/i,
  /\b100%/i,
  /\bzero evidence\b/i,
];
const RAW_MD_RE = /\*/;
const RAW_ENUM_RE = /\b[A-Z]{2,}_[A-Z0-9_]{2,}\b/;
const TOKEN_STRIP_RE = /\{(fact|kb|const):[^}]+\}/g;

export function lintScienceKb(entries, sourcesArray, nowDate = new Date()) {
  const errors = [];
  const warnings = [];
  const sourceMap = new Map();

  for (const s of sourcesArray) {
    sourceMap.set(s.id, s);
    if (!s.doi) errors.push(`Source ${s.id} missing DOI`);
    if (!s.verifiedBy) errors.push(`Source ${s.id} missing verifiedBy`);
    if (s.verifiedAt) {
      const [y, m] = s.verifiedAt.split('-').map(Number);
      const monthsOld = (nowDate.getFullYear() - y) * 12 + (nowDate.getMonth() + 1 - m);
      if (monthsOld > 18) warnings.push(`Source ${s.id} verifiedAt (${s.verifiedAt}) is >18 months old`);
    }
  }

  for (const entry of entries) {
    const pfx = `KB[${entry.id}]`;
    if (!['strong', 'moderate', 'emerging', 'contested'].includes(entry.evidenceTier)) {
      errors.push(`${pfx} invalid evidenceTier`);
    }
    if (!entry.reviewedAt) errors.push(`${pfx} missing reviewedAt`);
    if (['emerging', 'contested'].includes(entry.evidenceTier) && !entry.uncertainty) {
      errors.push(`${pfx} requires uncertainty for tier ${entry.evidenceTier}`);
    }
    for (const sid of entry.sourceIds || []) {
      if (!sourceMap.has(sid)) errors.push(`${pfx} cites unknown sourceId: ${sid}`);
    }

    const claimDigits = new Set((entry.claims || []).map((c) => {
      if (!sourceMap.has(c.sourceId)) errors.push(`${pfx} claim cites unknown sourceId: ${c.sourceId}`);
      return c.text;
    }));

    const fieldsToScan = [
      ['verdict', entry.verdict],
      ['why', entry.why],
      ['uncertainty', entry.uncertainty || ''],
      ...(entry.rules || []).map((r, i) => [`rules[${i}].line`, r.line]),
    ];

    for (const [fname, text] of fieldsToScan) {
      if (!text) continue;
      if (RAW_MD_RE.test(text)) errors.push(`${pfx}.${fname} contains raw asterisk`);
      if (RAW_ENUM_RE.test(text)) errors.push(`${pfx}.${fname} contains raw enum underscore`);
      for (const re of BANNED_PHRASES) {
        if (re.test(text)) errors.push(`${pfx}.${fname} contains banned phrase ${re}`);
      }
      const withoutTokens = text.replace(TOKEN_STRIP_RE, '');
      const digitMatches = withoutTokens.match(/\d+(\.\d+)?/g) || [];
      if (digitMatches.length > 0 && claimDigits.size === 0) {
        errors.push(`${pfx}.${fname} has unsourced numeric claim(s): ${digitMatches.join(', ')}`);
      }
    }

    for (const r of entry.rules || []) {
      for (const key of Object.keys(r.when || {})) {
        if (!ALLOWED_PREDICATE_KEYS.has(key)) errors.push(`${pfx} uses unknown predicate key: ${key}`);
      }
    }
  }

  return { errors, warnings };
}

// Auto-run when invoked directly
const isDirectRun = process.argv[1] && (
  import.meta.url === `file://${process.argv[1]}` ||
  import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` ||
  process.argv[1].replace(/\\/g, '/').endsWith('lint-coach-kb.mjs')
);

if (isDirectRun) {
  const sourcesPath = path.resolve('src/backend/engines/coach/science/sources.json');
  const sources = JSON.parse(fs.readFileSync(sourcesPath, 'utf8'));
  const { errors, warnings } = lintScienceKb(SCIENCE_KB, sources);
  warnings.forEach((w) => console.warn(`WARN: ${w}`));
  if (errors.length) {
    errors.forEach((e) => console.error(`ERROR: ${e}`));
    process.exit(1);
  }
  console.log(`KB Lint PASSED: ${SCIENCE_KB.length} entries, ${sources.length} verified sources, 0 errors.`);
}
