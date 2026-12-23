module.exports = {
  testEnvironment: 'node',
  transform: {
    '^.+\\.[cm]?js$': 'babel-jest'
  },
  testMatch: [
    '<rootDir>/tests/js/**/*.test.js'
  ],
  collectCoverageFrom: [
    'public/assets/js/**/*.js'
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text-summary', 'lcov'],
  coverageProvider: 'babel'
};

