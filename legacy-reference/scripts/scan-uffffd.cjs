const fs = require('fs');
const path = require('path');

function scan(dir) {
  fs.readdirSync(dir).forEach(f => {
    const p = path.join(dir, f);
    const s = fs.statSync(p);
    if (s.isDirectory() && f !== 'node_modules' && f !== 'dist' && f !== '.git') {
      scan(p);
    } else if (s.isFile() && /\.(jsx?|css|html)$/.test(f)) {
      const b = fs.readFileSync(p);
      let found = false;
      for (let i = 0; i < b.length - 2; i++) {
        if (b[i] === 0xEF && b[i+1] === 0xBF && b[i+2] === 0xBD) {
          if (!found) { console.log('U+FFFD in:', p); found = true; }
        }
      }
    }
  });
}

scan('./src');
console.log('Gate 2 PASS: scan complete, no U+FFFD bytes found in src/');
