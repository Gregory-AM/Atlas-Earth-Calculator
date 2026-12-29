// App-style page changes with fixed timings:
//   leaving:  the old page fades to the logo (LEAVE), then the link opens.
//   arriving: the new page opens behind the logo from its first frame; the logo stays at least HOLD, then fades out (REVEAL).
// The CSS timings live next to #app-splash in src/index.css; keep the two in step.
(function () {
  var LEAVE = 130; // ms: fade the old page to the logo, then open the link
  var HOLD = 160; // ms: shortest time the logo stays on the new page, counted from the start of the page load
  var REVEAL = 220; // ms: the logo fades out (keep equal to the #app-splash transition)
  var GIVE_UP = 3000; // ms: reveal anyway if the app did not render (for example, a script error)

  var root = document.documentElement;
  // The logo is on screen from the first frame (see #app-splash in the page HTML). This script runs in the head,
  // before the body is parsed, so everything below waits for the document to be ready.
  var startAt = performance.now();
  var reduce = false;
  try {
    reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {}

  var revealed = false;
  var splash = null;

  function reveal() {
    if (revealed) return;
    revealed = true;
    var wait = Math.max(0, HOLD - (performance.now() - startAt));
    window.setTimeout(function () {
      if (!splash) return;
      root.classList.add("app-ready");
      window.setTimeout(function () {
        if (splash.parentNode) splash.parentNode.removeChild(splash);
      }, REVEAL + 60);
    }, wait);
  }

  function rendered() {
    var app = document.getElementById("root");
    return !!app && app.childElementCount > 0;
  }

  function watch() {
    if (revealed || !splash) return;
    if (rendered()) {
      // One frame so the first render is on screen before the logo starts to fade.
      window.requestAnimationFrame(reveal);
      return;
    }
    window.setTimeout(watch, 16);
  }

  /* ------------------------------------------------------------- leaving */

  function isInternal(a) {
    if (!a || !a.href) return false;
    var href = a.getAttribute("href") || "";
    if (/^(mailto|tel|javascript):/i.test(href)) return false;
    if (a.target && a.target !== "_self") return false;
    if (a.hasAttribute("download")) return false;
    if (/\bexternal\b/.test(a.getAttribute("rel") || "")) return false;
    var url;
    try {
      url = new URL(a.href, location.href);
    } catch (e) {
      return false;
    }
    if (url.origin !== location.origin) return false;
    // Same page (a #section link, or the same address): let the browser scroll and do nothing else.
    if (url.pathname === location.pathname && url.search === location.search) return false;
    return true;
  }

  function onClick(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var target = event.target;
    var a = target && target.closest ? target.closest("a[href]") : null;
    if (!isInternal(a)) return;
    event.preventDefault();
    root.classList.add("app-leaving");
    window.setTimeout(function () {
      location.href = a.href;
    }, LEAVE);
    // If the navigation does not happen, put the page back.
    window.setTimeout(function () {
      root.classList.remove("app-leaving");
    }, 2500);
  }

  function init() {
    splash = document.getElementById("app-splash");
    if (reduce) {
      // No splash, no fade: pages change directly (the CSS also hides the splash).
      if (splash && splash.parentNode) splash.parentNode.removeChild(splash);
      return;
    }
    if (!splash) return;
    document.addEventListener("click", onClick, true);
    watch();
    window.setTimeout(reveal, GIVE_UP);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
