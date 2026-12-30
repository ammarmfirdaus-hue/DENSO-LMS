// ============================================================================
// DENSO-LMS Backend — ESLint flat config (Node.js CommonJS, Express 5)
// Aligned with SonarQube JavaScript rules. Run via `npm run lint`.
// ============================================================================
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  {
    ignores: ['node_modules/**', 'coverage/**', 'uploads/**', 'database/migrations/**', '*.min.js'],
  },
  js.configs.recommended,
  {
    files: ['eslint.config.js', 'src/**/*.js', 'scripts/**/*.js', 'tests/**/*.js', 'database/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: { ...globals.node, ...globals.jest },
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      // Structured logs rely on stdout/stderr console wrappers in app-logger.
      'no-console': 'off',
      // Allow intentional empty catch blocks for fallback cleanup handlers.
      'no-empty': ['error', { allowEmptyCatch: true }],
      eqeqeq: ['warn', 'smart'],
      'prefer-const': 'warn',
    },
  },
  {
    files: ['tests/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      'no-console': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
      eqeqeq: ['warn', 'smart'],
      'prefer-const': 'warn',
    },
  },
];
