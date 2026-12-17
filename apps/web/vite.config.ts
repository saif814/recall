import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // The shared package is TypeScript source inside the monorepo; alias it so Vite (and Vercel builds) compile it directly.
    alias: { "@recall/shared": fileURLToPath(new URL("../../packages/shared/src/index.ts", import.meta.url)) },
  },
  server: { port: 5173 },
});
