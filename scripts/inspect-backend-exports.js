import fs from 'fs';
import path from 'path';

function inspectDir(dir) {
  const files = fs.readdirSync(dir);
  for (const f of files) {
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) {
      inspectDir(full);
    } else if (f.endsWith('.js')) {
      const content = fs.readFileSync(full, 'utf8');
      const exports = [];
      const exportMatches = content.matchAll(/export\s+(?:default\s+)?(?:const|function|class|let|var)\s+([a-zA-Z0-9_$]+)/g);
      for (const m of exportMatches) {
        exports.push(m[1]);
      }
      console.log(`${full.replace(/^.*src[\\/]/, 'src/')}: ${exports.join(', ')}`);
    }
  }
}

console.log('--- BACKEND EXPORTS ---');
inspectDir('src/backend');
