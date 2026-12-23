import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages serves this at /<repo>/, which the workflow passes in.
export default defineConfig({
  base: process.env.VITE_BASE_PATH || "/",
  plugins: [react()],
  build: { target: "es2022" },
});
