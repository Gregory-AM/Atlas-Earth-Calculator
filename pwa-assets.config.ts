import { defineConfig, minimal2023Preset } from "@vite-pwa/assets-generator/config";

/** App icons from public/favicon.svg: `npx pwa-assets-generator`. Maskable icons sit on the app's dark canvas. */
export default defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0.05 },
    maskable: { ...minimal2023Preset.maskable, padding: 0.3, resizeOptions: { background: "#060708" } },
    apple: { ...minimal2023Preset.apple, padding: 0.3, resizeOptions: { background: "#060708" } },
  },
  images: ["public/favicon.svg"],
});
