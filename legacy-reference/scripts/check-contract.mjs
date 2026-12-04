import fs from 'node:fs';

const checks = [
  { name: 'App.jsx: header-profile-pill', file: 'src/App.jsx', needle: 'data-testid="header-profile-pill"' },
  { name: 'App.jsx: hw-blueprint-overlay', file: 'src/App.jsx', needle: 'hw-blueprint-overlay' },
  { name: 'App.jsx: data-haki-canvas', file: 'src/App.jsx', needle: 'data-haki-canvas' },
  { name: 'TodayScreen.jsx: creatine-tick', file: 'src/screens/TodayScreen.jsx', needle: 'data-testid="creatine-tick"' },
  { name: 'RestChronometer.jsx: rest-chronometer', file: 'src/components/RestChronometer.jsx', needle: 'data-testid="rest-chronometer"' },
  { name: 'FloatingDock.jsx: dock-tab', file: 'src/components/ui/FloatingDock.jsx', needle: 'data-testid={`dock-tab-${tab.id}`}' },
  { name: 'FloatingDock.jsx: hw-dock', file: 'src/components/ui/FloatingDock.jsx', needle: 'hw-dock' },
  { name: 'CycleTelemetryCard.jsx: cycle-telemetry-card', file: 'src/components/CycleTelemetryCard.jsx', needle: 'data-testid="cycle-telemetry-card"' },
  { name: 'SettingsScreen.jsx: athlete-profile-card', file: 'src/screens/SettingsScreen.jsx', needle: 'data-testid="athlete-profile-card"' },
  { name: 'SettingsScreen.jsx: Back to Today', file: 'src/screens/SettingsScreen.jsx', needle: 'aria-label="Back to Today"' },
  { name: 'OnboardingFlow.jsx: goal-fat_loss', file: 'src/components/OnboardingFlow.jsx', needle: 'goal-fat_loss' },
  { name: 'OnboardingFlow.jsx: onboarding-next-btn', file: 'src/components/OnboardingFlow.jsx', needle: 'data-testid="onboarding-next-btn"' },
  { name: 'OnboardingFlow.jsx: onboarding-back-btn', file: 'src/components/OnboardingFlow.jsx', needle: 'data-testid="onboarding-back-btn"' },
  { name: 'uiux.css: body background', file: 'src/styles/uiux.css', needle: 'background-color: var(--bg);' },
  { name: 'uiux.css: hw-blueprint-overlay', file: 'src/styles/uiux.css', needle: '.hw-blueprint-overlay' },
];

let allPassed = true;
for (const c of checks) {
  const content = fs.readFileSync(c.file, 'utf-8');
  const ok = content.includes(c.needle);
  console.log(`${ok ? '✓' : '✗'} ${c.name}`);
  if (!ok) allPassed = false;
}

if (!allPassed) {
  console.error('Some contract checks failed!');
  process.exit(1);
} else {
  console.log('\nAll 15 contract checks passed successfully!');
}
