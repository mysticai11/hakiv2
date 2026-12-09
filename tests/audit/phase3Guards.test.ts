import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import { VaultRepository } from '../../src/data/vaultRepository';
import { usePreferencesStore } from '../../src/state/preferencesStore';

function walkTsFiles(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkTsFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

describe('Clean-Slate Anti-Old-UI Guardrails & Phase 0 Invariants', () => {
  it('keeps dark theme default cleanly in preferencesStore and VaultRepository', async () => {
    expect(usePreferencesStore.getState().theme).toBe('dark');

    const db = await openNodeSqliteDatabase(':memory:');
    try {
      const repo = new VaultRepository(db);
      await repo.ensureDefaultProfile('2026-12-07T00:00:00.000Z');
      const storedTheme = await repo.getSetting('theme', 'dark');
      expect(storedTheme).toBe('dark');

      const bundle = await repo.exportVaultBundle('2026-12-07T00:00:00.000Z');
      expect(bundle.settings?.theme).toBe('dark');
    } finally {
      await db.close();
    }
  });

  it('enforces zero imports of deleted legacy folders or scoped Skia v2 across app/ and src/', () => {
    const root = process.cwd();
    const activeFiles = [
      ...walkTsFiles(path.join(root, 'src')),
      ...walkTsFiles(path.join(root, 'app')),
    ];
    const offending: string[] = [];
    for (const file of activeFiles) {
      const text = fs.readFileSync(file, 'utf8');
      if (
        text.includes('legacy-ui') ||
        text.includes('legacy-reference') ||
        text.includes('@shopify/react-native-skia')
      ) {
        offending.push(path.relative(root, file));
      }
    }
    expect(offending).toEqual([]);
  });

  it('confirms all rejected old UI archives, old UI layers, and rebuild specs remain permanently deleted and Phase 0 rules exist', () => {
    const root = process.cwd();
    const permanentlyDeletedPaths = [
      'legacy-ui',
      'legacy-reference',
      'docs/rebuild',
      'src/ui',
      'src/design-system',
      'public/assets/aistudio',
    ];
    for (const rel of permanentlyDeletedPaths) {
      expect(fs.existsSync(path.join(root, rel))).toBe(false);
    }

    const agentsMd = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
    expect(agentsMd).toContain('PERMANENT BAN');
    expect(agentsMd).toContain('## 5. Verified 2026 Native Graphics');

    expect(
      fs.existsSync(path.join(root, '.agents/skills/haki-rebuild-gates/SKILL.md'))
    ).toBe(true);
  });
});
