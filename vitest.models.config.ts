import { defineConfig } from 'vitest/config';

/** Model-backed tests: need the ONNX files locally (SS_MODELS), run with `npm run test:models`. */
export default defineConfig({
  test: { environment: 'node', include: ['tests/models/**/*.test.ts'], testTimeout: 600_000 },
});
