import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // New in the React 19 lint set. Kept as warnings so the upgrade does not
      // have to restructure working components; fix them as files are touched.
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/static-components": "warn",
    },
  },
  globalIgnores([".next/**", ".next-dev/**", "convex/_generated/**", "next-env.d.ts", "scripts/**", "tmp-*"]),
]);

export default eslintConfig;
