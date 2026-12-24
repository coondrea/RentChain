import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // Adresele contractelor sunt în ../deployments, în afara folderului frontend.
    fs: { allow: [".."] },
  },
});
