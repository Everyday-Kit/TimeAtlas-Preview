import { version } from "./scripts/version.mjs";
process.env.VITE_VERSION = version;
import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  build: {
    cssCodeSplit: true,
    rollupOptions: {
      output: { manualChunks: { tzdb: ["./src/data/civil.json"], "zone-names": ["./src/data/zone-names-zh.ts"] } },
    },
    modulePreload: false,
    target: "safari16",
    assetsInlineLimit: 0,
  },
});
