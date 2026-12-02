import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const appDataMode = String(process.env.VITE_APP_DATA_MODE || env.VITE_APP_DATA_MODE || "demo").trim().toLowerCase();
  const apiUrl = process.env.MEJIN_API_URL || env.MEJIN_API_URL || "http://localhost:4000";
  const authApiUrl = process.env.AUTH_API_URL || env.AUTH_API_URL || "http://127.0.0.1:3001";

  return {
    define: {
      __PLAVSKY_DEMO_MODE__: JSON.stringify(appDataMode === "demo"),
    },
    plugins: [react()],
    server: {
      host: "127.0.0.1",
      allowedHosts: ["127.0.0.1.nip.io"],
      proxy: {
        "/api/auth": {
          target: authApiUrl,
          changeOrigin: true,
        },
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
