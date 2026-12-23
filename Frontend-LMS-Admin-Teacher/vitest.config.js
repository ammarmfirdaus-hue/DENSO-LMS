import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['tests/vitest/**/*.test.{js,jsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage-vitest',
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/main.jsx', 'src/utils/userGuide.js']
    }
  }
});

