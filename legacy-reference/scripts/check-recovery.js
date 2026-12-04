import fs from 'fs';

const content = fs.readFileSync('src/core/data/recoveryEngine.js', 'utf8');
const lines = content.split('\n');
lines.forEach((l, i) => {
  if (l.toLowerCase().includes('fatigue') || l.toLowerCase().includes('cns') || l.toLowerCase().includes('break')) {
    console.log(`Line ${i + 1}: ${l.trim()}`);
  }
});
