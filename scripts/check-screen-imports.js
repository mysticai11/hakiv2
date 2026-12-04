import fs from 'fs';

const screens = [
  'src/App.jsx',
  'src/screens/TodayScreen.jsx',
  'src/screens/GymScreen.jsx',
  'src/screens/ProgressScreen.jsx',
  'src/screens/NutritionScreen.jsx',
  'src/screens/HistoryScreen.jsx',
  'src/screens/WeightScreen.jsx',
  'src/screens/SplitEditorScreen.jsx',
  'src/screens/ProfileScreen.jsx',
  'src/screens/AthleteDiagnosticsScreen.jsx',
  'src/screens/ExerciseDetailScreen.jsx',
];

for (const scr of screens) {
  if (fs.existsSync(scr)) {
    const content = fs.readFileSync(scr, 'utf8');
    const imports = content.match(/import\s+.*?from\s+['"].*?['"]/g) || [];
    console.log(`\n=== ${scr} ===`);
    imports.forEach(i => console.log('  ', i));
  }
}
