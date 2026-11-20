import { cloudflare } from "@cloudflare/vite-plugin";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

/**
 * `REFS_REMOTE=1` runs local dev against production data: D1 and the OAuth KV become remote bindings. Pushes and
 * email stay local, so dev never feeds the production queue or sends mail. Everything else you do is real.
 */
const remote = process.env.REFS_REMOTE === "1";

export default defineConfig({
  plugins: [
    cloudflare({
      viteEnvironment: { name: "ssr" },
      config: remote
        ? (config) => {
            config.d1_databases = [{ binding: "DB", database_name: "refs", database_id: "4ea63a47-23af-48d9-8bac-5d9159eaf2fa", migrations_dir: "migrations", remote: true }];
            config.kv_namespaces = [{ binding: "OAUTH_KV", id: "7bb4a2982fd443b7a4cb685b416428bb", remote: true }];
          }
        : undefined,
    }),
    tailwindcss(),
    reactRouter(),
  ],
  server: { port: 8787 },
  optimizeDeps: { include: ["@base-ui/react/*", "@phosphor-icons/react", "react-router", "react", "react-dom", "react-dom/client"] },
});
