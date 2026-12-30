// ============================================================================
// DENSO-LMS Frontend — ESLint flat config (React 19 + Vite, ESM)
// Aligned with SonarQube JavaScript rules. Run via `npm run lint`.
// ============================================================================
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';

// Shared rules for application source and React tests.
const sharedRules = {
  ...react.configs.flat.recommended.rules,
  ...reactHooks.configs.recommended.rules,
  // React 17+ JSX transform handles scope without manual React imports.
  'react/react-in-jsx-scope': 'off',
  'react/prop-types': 'warn',
  'react/jsx-child-element-spacing': 'warn',
  'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
  // Allow intentional empty catch blocks in resilient browser fallback paths.
  'no-empty': ['error', { allowEmptyCatch: true }],
  'no-console': ['warn', { allow: ['warn', 'error'] }],
  // React Hooks v7 compiler guidance rules kept as warnings and satisfied in source code.
  'react-hooks/set-state-in-effect': 'warn',
  'react-hooks/refs': 'warn',
  'react-hooks/static-components': 'warn',
  'react-hooks/purity': 'warn',
};

const jsxLanguageOptions = {
  ecmaVersion: 'latest',
  sourceType: 'module',
  parserOptions: { ecmaFeatures: { jsx: true } },
};

export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'public/**', '*.min.js'],
  },
  js.configs.recommended,
  {
    files: ['*.config.{js,mjs,cjs}'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node } },
    rules: { 'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] },
  },
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: { ...jsxLanguageOptions, globals: { ...globals.browser, ...globals.node } },
    plugins: { react, 'react-hooks': reactHooks },
    settings: { react: { version: 'detect' } },
    rules: sharedRules,
  },
  {
    files: ['tests/**/*.{js,jsx}'],
    languageOptions: { ...jsxLanguageOptions, globals: { ...globals.browser, ...globals.node, ...globals.jest } },
    plugins: { react, 'react-hooks': reactHooks },
    settings: { react: { version: 'detect' } },
    rules: sharedRules,
  },
  {
    files: ['tests/**/*.cjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: { ...globals.browser, ...globals.node, ...globals.jest },
    },
    rules: { 'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] },
  },
  {
    files: ['tests/**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser, ...globals.node } },
    rules: { 'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }], 'no-console': 'off' },
  },
];
