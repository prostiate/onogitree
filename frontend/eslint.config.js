import tsParser from "@typescript-eslint/parser";
import tsPlugin from "@typescript-eslint/eslint-plugin";

export default [
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      "wailsjs/**",
      "coverage/**",
    ],
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    plugins: {
      "@typescript-eslint": tsPlugin,
    },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
        },
      ],
      "no-undef": "off",
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "lucide-solid",
              message:
                "Import icons from src/icons.ts so Vite and tsc skip the 1,700-module lucide-solid barrel.",
            },
          ],
          patterns: [
            {
              group: ["lucide-solid/*"],
              message:
                "Re-export the icon from src/icons.ts and import it from there.",
            },
          ],
        },
      ],
    },
  },
  {
    // The icon entry point is the only place allowed to touch lucide-solid.
    files: ["src/icons.ts"],
    rules: {
      "no-restricted-imports": "off",
    },
  },
];
