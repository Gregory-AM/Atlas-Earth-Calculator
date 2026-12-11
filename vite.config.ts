import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

const DARK = "#060708";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Installable app that opens straight on the calculator and works offline (all pages are cached).
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "script-defer",
      includeAssets: ["favicon.svg", "favicon.ico", "apple-touch-icon.png"],
      manifest: {
        id: "/",
        name: "Rent Calculator for Atlas Earth",
        short_name: "Rent Calc",
        description: "See what your Atlas Earth parcels earn every second, day, month and year, with ad boosts, Super Rent Boost events and passport badges.",
        start_url: "/calculator/",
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
          { name: "Rates & tiers", url: "/rates/", icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Challenges", url: "/challenges/", icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }] },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico}"],
        // Four real pages, each precached at its own URL ("/calculator/" → calculator/index.html).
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
  },
  build: {
    rollupOptions: {
      // Four pages: the product homepage, the calculator, rates & tiers, and challenge tickets.
      input: {
        home: "index.html",
        calculator: "calculator/index.html",
        rates: "rates/index.html",
        challenges: "challenges/index.html",
      },
    },
  },
});
