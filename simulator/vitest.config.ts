import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['src/gasMath.ts', 'src/stateMachine.ts', 'src/calibration.ts'],
      thresholds: { statements: 96, branches: 95, functions: 100, lines: 98 },
    },
    
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
