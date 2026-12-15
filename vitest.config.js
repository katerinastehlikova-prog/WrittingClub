import { defineConfig } from 'vitest/config';
// Jen unit testy a kontrola buildu; e2e testy spouští Playwright (tests/e2e).
export default defineConfig({ test: { include: ['tests/*.test.js'] } });
