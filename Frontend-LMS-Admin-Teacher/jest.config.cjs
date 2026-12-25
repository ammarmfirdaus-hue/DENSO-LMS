module.exports = {
  testTimeout: 15000,
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/tests/jest-setup.cjs'],
  transform: {
    '^.+\\.[jt]sx?$': 'babel-jest'
  },
  moduleNameMapper: {
    '\\.css$': 'identity-obj-proxy',
    '\\?url$': '<rootDir>/tests/helpers/asset-url-stub.cjs',
    '\\.(png|jpg|jpeg|webp|gif|svg|woff2?|pdf)$': '<rootDir>/tests/helpers/asset-url-stub.cjs'
  },
  transformIgnorePatterns: [
    '/node_modules/(?!(pdfjs-dist|lucide-react|driver\\.js)/)'
  ],
  testMatch: [
    '<rootDir>/tests/**/*.test.[jt]s?(x)'
  ],
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/tests/features/browser-pages\\.test\\.js$'
  ],
  collectCoverageFrom: [
    'src/**/*.{js,jsx}'
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text-summary', 'lcov'],
  coverageProvider: 'babel'
};

