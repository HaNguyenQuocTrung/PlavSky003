import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiUrl = process.env.MEJIN_API_URL || env.MEJIN_API_URL || "http://localhost:4000";

  return {
    plugins: [react()],
    server: {
      proxy: {
        "/api/mejin": {
          target: apiUrl,
          changeOrigin: true,
          configure(proxy) {
            proxy.on("proxyReq", (proxyReq) => {
              const secret = process.env.MEJIN_API_SECRET || env.MEJIN_API_SECRET;
              if (secret) proxyReq.setHeader("x-mejin-secret", secret);
            });
          },
        },
      },
    },
  };
});
