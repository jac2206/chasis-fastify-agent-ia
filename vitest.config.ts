import { defaultExclude, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["test/**/*.spec.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: ["src/**/*.ts"],
      exclude: [
        ...defaultExclude,
        "**/*.spec.ts",
        "**/node_modules/**",
        "**/application/dto/**",
        "**/interfaces/**",
        "**/*.interface.ts",
        "**/types/**",
        "src/main.ts",
        "src/generated/**",
      ],
    },
  },
});
