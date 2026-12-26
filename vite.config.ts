import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { reviewLogin } from "./scripts/review-login";
const reviewTarget = "http://127.0.0.1:15190";
const target = process.env.OVERLOAD_ADMIN_API_TARGET || reviewTarget;
const proxy = { "/api/v1/admin": { target, changeOrigin: false } };
export default defineConfig({
  plugins: [react(), target === reviewTarget && reviewLogin()],
  server: { proxy },
  preview: { proxy },
  define: {
    __ADMIN_VERSION__: JSON.stringify(
      process.env.npm_package_version || "0.1.0",
    ),
    __ADMIN_ENVIRONMENT__: JSON.stringify(
      process.env.OVERLOAD_ADMIN_ENVIRONMENT || "로컬 검수",
    ),
  },
});
