module.exports = {
  testTimeout: 15000,
  testEnvironment: 'node',
  transform: {
    '^.+\\.[cm]?js$': 'babel-jest'
  },
  testMatch: [
    '<rootDir>/tests/js/**/*.test.js'
  ],
  collectCoverageFrom: [
    'public/assets/js/**/*.js',
    '!public/assets/js/vendor/**',
    '!public/assets/js/**/*.min.js'
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text-summary', 'lcov'],
  coverageProvider: 'babel'
};

