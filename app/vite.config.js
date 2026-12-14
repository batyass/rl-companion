import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installAutoRefresh } from "../tools/fetch-shop/auto-refresh.mjs";

const appDir = path.dirname(fileURLToPath(import.meta.url));
const SHOP_FILE = path.join(appDir, "public", "shop.json");

// The app fetches /api/shop in dev (same path server.js serves in production).
// In a static build it reads the baked public/shop.json instead.
function shopApi() {
  return {
    name: "rl-shop-api",
    configureServer(server) {
      // Re-run the fetch in the background when the shop data goes stale, so
      // the dev site refreshes itself daily without cron.
      installAutoRefresh();

      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url, "http://127.0.0.1");
        if (url.pathname !== "/api/shop") {
          next();
          return;
        }
        try {
          const raw = JSON.parse(fs.readFileSync(SHOP_FILE, "utf8"));
          raw.generatedAt = fs.statSync(SHOP_FILE).mtimeMs;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache");
          res.end(JSON.stringify(raw));
        } catch {
          res.statusCode = 404;
          res.end(JSON.stringify({ error: "no shop data yet" }));
        }
      });
    },
  };
}

export default defineConfig({
  root: appDir,
  plugins: [
    react(),
    shopApi(),
    VitePWA({
      // Ship our own manifest.webmanifest (with PNG icons) from public/.
      manifest: false,
      registerType: "autoUpdate",
      // Offline-first service worker, generated with Workbox at build time.
      workbox: {
        // Precache the app shell, fonts, the baked shop.json snapshot, and the
        // install assets. Item art is on itemshop.gg's CDN and changes daily,
        // so it is runtime-cached instead of precached.
        globPatterns: [
          "**/*.{js,css,html,svg,json,woff2,ttf}",
          "icons/*.png",
          "splash/*.png",
          "assets/**/*.glb",
        ],
        cleanupOutdatedCaches: true,
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            // Live shop data: network-first, falls back to the last good
            // response (or the precached snapshot) when offline.
            urlPattern: /\/api\/(shop|catalogue)/,
            handler: "NetworkFirst",
            options: {
              cacheName: "rl-api",
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 20, maxAgeSeconds: 7 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Item artwork and any other images: cache aggressively so a
            // loaded shop keeps its art offline.
            urlPattern: /\.(webp|png|jpe?g|avif|gif|svg)(\?.*)?$/,
            handler: "CacheFirst",
            options: {
              cacheName: "rl-art",
              expiration: { maxEntries: 600, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    strictPort: true,
    host: "127.0.0.1",
  },
  build: {
    outDir: path.join(appDir, "dist"),
    emptyOutDir: true,
  },
});
