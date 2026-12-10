/**
 * Keeps the installed app current. A new service worker takes over as soon as it downloads (see
 * skipWaiting / clientsClaim in vite.config.ts); this reloads the page once when that happens, so the
 * newest version shows without a hard refresh. Skipped on a first visit, when nothing old is on screen.
 */
if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  });
}
