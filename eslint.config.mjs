import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // New in the React 19 lint set; kept as warnings so the port does not
      // have to restructure working components.
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/static-components": "warn",
    },
  },
  globalIgnores([
    "dist/**",
    ".next/**",
    ".vinext/**",
    ".wrangler/**",
    ".sites-runtime/**",
    "outputs/**",
    "work/**",
    "convex/_generated/**",
    "next-env.d.ts",
    // Vendored from the ChatGPT Sites starter template.
    "scripts/**",
    "worker/**",
    "lib/connector-*",
    "lib/connectors.ts",
  ]),
]);

export default eslintConfig;
