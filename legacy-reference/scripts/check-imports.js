import fs from 'fs';
import path from 'path';

function findImports(dir) {
  for (const f of fs.readdirSync(dir)) {
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) {
      if (!['node_modules', '.git', 'dist'].includes(f)) findImports(full);
    } else if (f.endsWith('.js') || f.endsWith('.jsx')) {
      const content = fs.readFileSync(full, 'utf8');
      if (content.includes('backend') && !full.includes(path.join('src', 'backend'))) {
        console.log('Uses backend:', full);
      }
      if (content.includes('core') && !full.includes(path.join('src', 'core'))) {
        // uses core
      }
    }
  }
}
findImports('src');
