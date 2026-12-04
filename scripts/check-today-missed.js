import fs from 'fs';

const content = fs.readFileSync('src/screens/TodayScreen.jsx', 'utf8');
const lines = content.split('\n');
lines.forEach((l, i) => {
  if (l.toLowerCase().includes('missed') || l.toLowerCase().includes('recovery')) {
    console.log(`Line ${i + 1}: ${l.trim()}`);
  }
});
