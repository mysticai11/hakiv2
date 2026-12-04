import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const RAW_COLOR_REGEX = '(#[0-9a-fA-F]{3,8}\\b|rgba?\\s*\\()';
const INLINE_UNIT_REGEX = '(\\bkg\\b|\\blb\\b)';

export default tseslint.config(
  {
    ignores: [
      'legacy-reference/**',
      'node_modules/**',
      'android/**',
      'ios/**',
      '.expo/**',
      'dist/**',
      'coverage/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts', 'src/**/*.tsx', 'app/**/*.ts', 'app/**/*.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['*legacy-reference*', '**/legacy-reference/**'],
              message: 'Never import from quarantined /legacy-reference inside src/ or app/.',
            },
          ],
          paths: [
            {
              name: 'react-native-reanimated',
              importNames: ['runOnJS'],
              message: 'Use scheduleOnRN from react-native-worklets instead of deprecated runOnJS.',
            },
          ],
        },
      ],
    },
  },
  // Guardrail 1: Pure TypeScript isolation inside src/domain/
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-*', 'expo', 'expo-*', '@react-navigation/*', '@shopify/*', 'zustand', '*legacy-reference*'],
              message: 'src/domain/ must remain 100% pure TypeScript with zero React, RN, Expo, or legacy imports.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'DOM globals are forbidden in src/domain/.' },
        { name: 'document', message: 'DOM globals are forbidden in src/domain/.' },
        { name: 'localStorage', message: 'Web Storage is forbidden in src/domain/.' },
        { name: 'indexedDB', message: 'IndexedDB is forbidden in src/domain/.' },
      ],
    },
  },
  // Guardrail 2: Zero raw hex/rgb colors & zero raw ms animation durations outside src/theme/
  {
    files: ['src/**/*.ts', 'src/**/*.tsx', 'app/**/*.ts', 'app/**/*.tsx'],
    ignores: ['src/theme/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `Literal[value=/${RAW_COLOR_REGEX}/]`,
          message: 'Raw hex/rgb colors are forbidden outside src/theme/. Import tokens from src/theme/tokens.',
        },
        {
          selector: `TemplateElement[value.raw=/${RAW_COLOR_REGEX}/]`,
          message: 'Raw hex/rgb colors in template literals are forbidden outside src/theme/.',
        },
        {
          selector: 'Property[key.name="duration"] > Literal[value=/^[0-9]+$/]',
          message: 'Raw ms animation durations are forbidden outside src/theme/. Use tokens.motion.durationMs.',
        },
      ],
    },
  },
  // Guardrail 3: Zero inline "kg"/"lb" string formatting or .toFixed() outside src/domain/formatters/
  {
    files: ['src/**/*.ts', 'src/**/*.tsx', 'app/**/*.ts', 'app/**/*.tsx'],
    ignores: [
      'src/theme/**',
      'src/domain/formatters/**',
      'src/domain/types.ts',
      'src/domain/backup/**',
      'src/domain/program/**',
      'src/domain/exercises/**',
      'src/data/**',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `Literal[value=/${RAW_COLOR_REGEX}/]`,
          message: 'Raw hex/rgb colors are forbidden outside src/theme/.',
        },
        {
          selector: 'Property[key.name="duration"] > Literal[value=/^[0-9]+$/]',
          message: 'Raw ms animation durations are forbidden outside src/theme/.',
        },
        {
          selector: 'CallExpression[callee.property.name="toFixed"]',
          message: 'Inline .toFixed() is forbidden outside src/domain/formatters/.',
        },
        {
          selector: `TemplateElement[value.raw=/${INLINE_UNIT_REGEX}/]`,
          message: 'Inline kg/lb unit formatting is forbidden outside src/domain/formatters/.',
        },
      ],
    },
  },
  // Tests & scripts allow legacy-reference comparison for golden parity tests
  {
    files: ['tests/**/*.ts', 'scripts/**/*.ts', 'scripts/**/*.mjs', 'app.config.ts'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'off',
    },
  }
);
