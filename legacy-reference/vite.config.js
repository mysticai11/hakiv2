import { execSync } from 'node:child_process';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

let gitCommit = 'dev';
try {
  gitCommit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .trim() || 'dev';
} catch {}

const buildTime = new Date().toISOString();

export default defineConfig({
  plugins: [react()],
  define: {
    __HAKI_BUILD_COMMIT__: JSON.stringify(gitCommit),
    __HAKI_BUILD_TIME__: JSON.stringify(buildTime),
  },
  server: {
    host: true,
    port: 5173,
    watch: {
      ignored: ['**/android/**', '**/dist/**', '**/.haki_backups/**', '**/.git/**']
    }
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      external: ['@capacitor/navigation-bar'],
      output: {
        manualChunks(id) {
          const nid = id.replace(/\\/g, '/');
          if (nid.includes('node_modules/react/') || nid.includes('node_modules/react-dom/') || nid.includes('node_modules/scheduler/')) {
            return 'vendor-react';
          }
          if (nid.includes('node_modules/motion') || nid.includes('node_modules/framer-motion')) {
            return 'vendor-motion';
          }
          if (nid.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (nid.includes('node_modules/@capacitor')) {
            return 'vendor-capacitor';
          }
        }
      }
    }
  }
});
