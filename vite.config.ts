import { cloudflare } from "@cloudflare/vite-plugin";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [cloudflare({ viteEnvironment: { name: "ssr" } }), tailwindcss(), reactRouter()],
  server: { port: 8787 },
  optimizeDeps: { include: ["@cloudflare/kumo/components/*", "@phosphor-icons/react", "react-router", "react", "react-dom", "react-dom/client"] },
});
