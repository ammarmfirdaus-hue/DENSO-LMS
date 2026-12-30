// ============================================================================
// DENSO-LMS Student (NATIVE-LMS-Student) — ESLint flat config
// Vanilla browser JavaScript assets. Aligned with SonarQube JavaScript rules.
// Run via `npm run lint`.
// ============================================================================
const js = require('@eslint/js');
const globals = require('globals');
const sonarjs = require('eslint-plugin-sonarjs');

const sourceRules = {
  ...js.configs.recommended.rules,
  ...sonarjs.configs.recommended.rules,
  'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
  // Allow intentional empty catch blocks in resilient browser fallback paths.
  'no-empty': ['error', { allowEmptyCatch: true }],
  'no-console': ['warn', { allow: ['warn', 'error'] }],
  eqeqeq: ['warn', 'smart'],
  'prefer-const': 'warn',
  // SonarQube JavaScript rules surfaced in the IDE Problems panel.
  'sonarjs/no-nested-conditional': 'warn',
  'sonarjs/no-nested-template-literals': 'warn',
  'sonarjs/cognitive-complexity': ['warn', 15],
  'sonarjs/no-ignored-exceptions': 'warn',
  'sonarjs/no-identical-functions': 'warn',
  'sonarjs/no-duplicate-string': ['warn', { threshold: 5 }],
  'sonarjs/no-nested-assignment': 'warn',
  'sonarjs/no-dead-store': 'warn',
  'sonarjs/prefer-while': 'warn',
  'sonarjs/no-small-switch': 'warn',
  'sonarjs/no-inverted-boolean-check': 'warn',
  'sonarjs/no-useless-catch': 'warn',
  'sonarjs/no-nested-switch': 'warn',
  'sonarjs/no-nested-functions': 'warn',
  'sonarjs/no-collapsible-if': 'warn',
  'sonarjs/no-redundant-boolean': 'warn',
  'sonarjs/no-redundant-optional': 'warn',
  'sonarjs/no-identical-conditions': 'warn',
  'sonarjs/no-identical-expressions': 'warn',
  'sonarjs/no-all-duplicated-branches': 'warn',
  'sonarjs/no-use-of-empty-return-value': 'warn',
  'sonarjs/no-undefined-assignment': 'warn',
  'sonarjs/no-undefined-argument': 'warn',
  'sonarjs/no-inconsistent-returns': 'warn',
  'sonarjs/prefer-immediate-return': 'warn',
  'sonarjs/prefer-single-boolean-return': 'warn',
  'sonarjs/prefer-object-literal': 'warn',
  'sonarjs/prefer-regexp-exec': 'warn',
  'sonarjs/no-unused-collection': 'warn',
  'sonarjs/no-redundant-assignments': 'warn',
  'sonarjs/no-useless-increment': 'warn',
  'sonarjs/no-useless-intersection': 'warn',
  'sonarjs/no-gratuitous-expressions': 'warn',
  'sonarjs/no-redundant-jump': 'warn',
  'sonarjs/elseif-without-else': 'warn',
  'sonarjs/no-duplicated-branches': 'warn',
  'sonarjs/no-misleading-array-reverse': 'warn',
  'sonarjs/no-array-delete': 'warn',
  'sonarjs/no-element-overwrite': 'warn',
  'sonarjs/no-collection-size-mischeck': 'warn',
  'sonarjs/no-floating-point-equality': 'warn',
  'sonarjs/no-hardcoded-passwords': 'warn',
  'sonarjs/no-hardcoded-secrets': 'warn',
  'sonarjs/no-intrusive-permissions': 'warn',
  'sonarjs/no-nested-incdec': 'warn'
};

module.exports = [
  {
    ignores: [
      'node_modules/**',
      'coverage/**',
      'vendor/**',
      'public/assets/js/**/*.min.js',
      'public/assets/css/**'
    ]
  },
  {
    files: ['public/assets/js/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: {
        ...globals.browser,
        ...globals.jest,
        // SweetAlert2 is loaded as a classic browser script (window.Swal).
        Swal: 'readonly'
      }
    },
    plugins: { sonarjs },
    rules: sourceRules
  },
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node, ...globals.jest }
    },
    plugins: { sonarjs },
    rules: {
      ...sourceRules,
      'no-console': 'off'
    }
  },
  {
    files: ['tests/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node }
    },
    plugins: { sonarjs },
    rules: {
      ...sourceRules,
      'no-console': 'off'
    }
  },
  {
    files: ['*.cjs', '*.config.cjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: { ...globals.node }
    },
    rules: { 'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] }
  }
];