import fs from 'fs';
import path from 'path';

const sheetsToCheck = [
  'CNSFatigueSheet',
  'MissedWorkoutPromptCard',
  'MissedWorkoutRecoverySheet',
  'SettingsSheet'
];

function checkUsage(dir) {
  for (const f of fs.readdirSync(dir)) {
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) {
      if (!['node_modules', '.git', 'dist'].includes(f)) checkUsage(full);
    } else if (f.endsWith('.js') || f.endsWith('.jsx')) {
      const content = fs.readFileSync(full, 'utf8');
      for (const s of sheetsToCheck) {
        if (content.includes(s) && !full.includes(s)) {
          console.log(`${s} is used in: ${full}`);
        }
      }
    }
  }
}

checkUsage('src');
