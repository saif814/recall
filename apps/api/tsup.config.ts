import { defineConfig } from "tsup";

// Bundles the API into a single ESM file. The shared workspace package is TypeScript source,
// so it must be bundled (noExternal) rather than resolved at runtime.
export default defineConfig({
  entry: ["src/server.ts"],
  format: ["esm"],
  platform: "node",
  target: "node20",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  noExternal: ["@recall/shared"],
});
