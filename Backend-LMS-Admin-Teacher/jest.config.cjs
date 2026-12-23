module.exports = {
  testEnvironment: 'node',
  testMatch: [
    '<rootDir>/tests/security/**/*.test.js',
    '<rootDir>/tests/features/**/*.test.js'
  ],
  moduleNameMapper: {
    '^web-push$': '<rootDir>/tests/helpers/web-push-stub.cjs'
  },
  collectCoverageFrom: [
    'src/**/*.js'
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text-summary', 'lcov'],
  testTimeout: 15000,
  setupFilesAfterEnv: ['<rootDir>/tests/helpers/jest-setup.cjs']
};
