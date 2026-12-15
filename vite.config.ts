import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    // Keep Effect tests on the same Vitest runner as Vite+ across pnpm peer variants.
    server: { deps: { inline: ["@effect/vitest"] } },
    include: [
      "packages/*/src/**/*.test.ts",
      "apps/*/src/**/*.test.ts",
      "src/**/*.test.ts",
    ],
  },
});
