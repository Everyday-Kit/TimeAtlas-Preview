import { version } from "./scripts/version.mjs";
process.env.VITE_VERSION = version;
import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  build: {
    cssCodeSplit: false,
    modulePreload: false,
    target: "safari16",
    assetsInlineLimit: 0,
  },
});
