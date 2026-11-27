import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    include: [
      "src/**/*.test.ts",
      "packages/core/**/*.test.ts",
      "plugin/src/**/*.test.ts",
    ],
  },
});
