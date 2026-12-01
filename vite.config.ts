import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "node:fs";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/supabase/vite";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    mcpPlugin(),
    mode === "development" && componentTagger(),
    VitePWA({
      registerType: "autoUpdate",
      devOptions: { enabled: false },
      manifest: false,
      workbox: {
        // Keep first-install precaching light; JS chunks and images are cached only as visitors use them.
        globPatterns: ["**/*.html", "**/*.css"],
        navigateFallbackDenylist: [/^\/~oauth/],
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === "navigate",
            handler: "NetworkFirst",
            options: { cacheName: "app-pages", networkTimeoutSeconds: 3 },
          },
          {
            urlPattern: ({ request }) => ["style", "script", "worker"].includes(request.destination),
            handler: "StaleWhileRevalidate",
            options: { cacheName: "app-assets" },
          },
          {
            urlPattern: ({ request }) => request.destination === "image",
            handler: "CacheFirst",
            options: {
              cacheName: "app-images",
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ].filter(Boolean),
  resolve: {
    // The ERP and embedded website have separate package manifests. Force all
    // imports from both source trees to share the root React runtime so Hooks
    // never execute against a second React dispatcher.
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
    alias: [
      {
        find: /^@\//,
        replacement: "",
        customResolver(source, importer) {
          const normalizedImporter = importer?.split(String.fromCharCode(92)).join("/") ?? "";
          const baseDir = normalizedImporter.includes("/website/src/") ? "website/src" : "src";
          const relative = source.replace(/^\/+/, "");
          const base = path.resolve(__dirname, baseDir, relative);
          const candidates = [
            base,
            ...[".ts", ".tsx", ".js", ".jsx", ".json", ".css"].map((extension) => base + extension),
            ...["index.ts", "index.tsx", "index.js", "index.jsx"].map((file) => path.join(base, file)),
          ];
          return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
        },
      },
    ],
  },
}));
