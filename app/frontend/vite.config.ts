import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const srcDirectory = fileURLToPath(new URL("./src", import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": srcDirectory } },
  server: {
    host: "0.0.0.0",
    proxy: { "/api": { target: "http://127.0.0.1:8000", changeOrigin: false } },
  },
});
