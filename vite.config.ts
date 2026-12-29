import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "node:fs";

const DARK = "#060708";

/** MapLibre starts its parser in a worker file that sits next to its own script, and Vite does not copy it. Without it the map never draws a parcel in production. */
const mapWorker = () => ({
  name: "maplibre-worker",
  generateBundle(this: { emitFile: (file: { type: "asset"; fileName: string; source: string }) => void }) {
    this.emitFile({ type: "asset", fileName: "assets/maplibre-gl-worker.mjs", source: readFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "utf8") as string });
  },
});

export default defineConfig({
  plugins: [
    mapWorker(),
    react(),
    tailwindcss(),
    // Installable app that opens straight on the calculator and works offline (all three pages are cached).
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "script-defer",
      includeAssets: ["favicon.svg", "favicon.ico", "apple-touch-icon.png"],
      manifest: {
        id: "/",
        name: "Rent Calculator for Atlas Earth",
        short_name: "Rent Calc",
        description: "See what your Atlas Earth parcels earn every second, day, month and year, with ad boosts, Super Rent Boost events and passport badges.",
        start_url: "/home/",
        scope: "/",
        display: "standalone",
        background_color: DARK,
        theme_color: DARK,
        categories: ["utilities", "games"],
        icons: [
          { src: "/pwa-64x64.png", sizes: "64x64", type: "image/png" },
          { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "/maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: [
          { name: "Calculator", url: "/calculator/", icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Atlas Bucks", url: "/bucks/", icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Season pass", url: "/season/", icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Reward ladder", url: "/ladder/", icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Challenges", url: "/challenges/", icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Rates & tiers", url: "/rates/", icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }] },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,ico}"],
        // Real pages, each precached at its own URL ("/calculator/" → calculator/index.html).
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        // A new version takes over straight away instead of waiting for every tab to close.
        skipWaiting: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === "https://fonts.googleapis.com",
            handler: "StaleWhileRevalidate",
            options: { cacheName: "google-fonts-css" },
          },
          {
            urlPattern: ({ url }) => url.origin === "https://fonts.gstatic.com",
            handler: "CacheFirst",
            options: { cacheName: "google-fonts", expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
  server: {
    host: "127.0.0.1",
    port: 5173,
    // Forward /api to the local helper (`npm run proxy`), which holds the live Atlas Earth session.
    // The map backend (npm run map:serve) answers /api/public; everything else under /api is the calculator's helper.
    proxy: { "/api/public": { target: "http://localhost:8788", changeOrigin: true }, "/api": { target: "http://localhost:8787", changeOrigin: true, rewrite: (path) => path.replace(/^\/api/, "") } },
  },
  // MapLibre starts its parser in a worker next to its own file; pre-bundling would leave that worker behind.
  optimizeDeps: {
    exclude: ["maplibre-gl"],
  },
  build: {
    rollupOptions: {
      // The homepage, the calculator, Atlas Bucks and rates & tiers. The map is open to everyone; the dashboard is hidden for now.
      input: {
        home: "index.html",
        calculator: "calculator/index.html",
        bucks: "bucks/index.html",
        planner: "planner/index.html",
        rates: "rates/index.html",
        season: "season/index.html",
        ladder: "ladder/index.html",
        challenges: "challenges/index.html",
        app: "home/index.html",
        // The profile page is hidden until it is released.
        signin: "signin/index.html",
        signup: "signup/index.html",
        map: "map/index.html",
        privacy: "privacy/index.html",
        terms: "terms/index.html",
      },
    },
  },
});
