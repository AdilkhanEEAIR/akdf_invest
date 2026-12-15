import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import boundaries from "eslint-plugin-boundaries";
import tseslint from "typescript-eslint";

const publicApi = "index.ts";

export default defineConfig([
  globalIgnores([
    ".next/**",
    ".next-e2e/**",
    "test-results/**",
    "playwright-report/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
  ]),
  ...nextVitals,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "error",
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "react/no-danger": "error",
    },
  },
  {
    files: ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      "boundaries/elements": [
        { type: "routes", pattern: "app", partialMatch: false },
        { type: "app", pattern: "src/app", partialMatch: false },
        { type: "pages", pattern: "src/pages/*", partialMatch: false, capture: ["slice"] },
        { type: "widgets", pattern: "src/widgets/*", partialMatch: false, capture: ["slice"] },
        { type: "features", pattern: "src/features/*", partialMatch: false, capture: ["slice"] },
        { type: "entities", pattern: "src/entities/*", partialMatch: false, capture: ["slice"] },
        { type: "shared", pattern: "src/shared/*", partialMatch: false, capture: ["segment"] },
      ],
    },
    rules: {
      "boundaries/no-unknown-files": "error",
      "boundaries/dependencies": [
        "error",
        {
          default: "disallow",
          policies: [
            { allow: { to: { origin: ["external", "core"] } } },
            {
              from: { element: { type: "routes" } },
              allow: { to: { element: { type: ["app", "pages"], fileInternalPath: publicApi } } },
            },
            {
              from: { element: { type: "app" } },
              allow: {
                to: {
                  element: {
                    type: ["pages", "widgets", "features", "entities", "shared"],
                    fileInternalPath: publicApi,
                  },
                },
              },
            },
            {
              from: { element: { type: "pages" } },
              allow: {
                to: {
                  element: {
                    type: ["widgets", "features", "entities", "shared"],
                    fileInternalPath: publicApi,
                  },
                },
              },
            },
            {
              from: { element: { type: "widgets" } },
              allow: {
                to: {
                  element: {
                    type: ["features", "entities", "shared"],
                    fileInternalPath: publicApi,
                  },
                },
              },
            },
            {
              from: { element: { type: "features" } },
              allow: {
                to: { element: { type: ["entities", "shared"], fileInternalPath: publicApi } },
              },
            },
            {
              from: { element: { type: "entities" } },
              allow: { to: { element: { type: "shared", fileInternalPath: publicApi } } },
            },
            {
              from: { element: { type: "shared" } },
              allow: { to: { element: { type: "shared", fileInternalPath: publicApi } } },
            },
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.{js,mjs,cjs}"],
    extends: [tseslint.configs.disableTypeChecked],
  },
]);
