import fs from 'fs';

const content = fs.readFileSync('src/screens/ProfileScreen.jsx', 'utf8');
const lines = content.split('\n');
lines.forEach((l, i) => {
  if (l.includes('MacroConflict')) {
    console.log(`ProfileScreen Line ${i + 1}: ${l.trim()}`);
  }
});
