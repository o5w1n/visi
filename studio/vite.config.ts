import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  // Relative, so the build works from a domain's root and from a folder such as GitHub Pages' /visi/.
  base: "./",
  plugins: [react()],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      "visi-react": path.resolve(__dirname, "../src/react/index.ts"),
      "@visi-core": path.resolve(__dirname, "../src/core"),
    },
  },
  server: {
    allowedHosts: true,
    fs: {
      allow: [path.resolve(__dirname, "..")],
    },
  },
});
