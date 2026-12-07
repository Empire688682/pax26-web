import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    testTimeout: 30000, // mongodb-memory-server needs time to start
    hookTimeout: 30000,
    include: ["src/server/church/__tests__/**/*.test.js"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
