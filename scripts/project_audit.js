import fs from 'node:fs';
import path from 'node:path';

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (['node_modules', '.git', 'dist', 'build', '.gradle'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

const allFiles = walk('.');
console.log('Total files found:', allFiles.length);
console.log('--- Key JS/JSX Files in src ---');
allFiles.filter(f => f.startsWith('src') && (f.endsWith('.js') || f.endsWith('.jsx'))).forEach(f => console.log(f));

