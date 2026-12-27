module.exports = {
  testEnvironment: 'node',
  // Transform ESM dependencies (sanitize-html -> htmlparser2 chain ships as
  // "type": "module") to CommonJS so Jest's CJS runtime can require them.
  transform: {
    '^.+\\.[jt]sx?$': [
      'babel-jest',
      {
        presets: [['@babel/preset-env', { targets: { node: 'current' } }]]
      }
    ]
  },
  transformIgnorePatterns: [
    '/node_modules/(?!htmlparser2|domelementtype|domhandler|domutils|entities|dom-serializer)'
  ],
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
