// Runs before the first paint: puts the saved theme on the page at once, so a page opens in the right colors
// (no white flash and no theme jump between pages).
try {
  var DARK = "#060708";
  var LIGHT = "#f4f4f1";
  var saved = JSON.parse(localStorage.getItem("atlas-earth-dashboard:v1") || "null");
  var theme = saved && saved.theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "light" ? LIGHT : DARK);
  // Paint the canvas colour straight away, before the stylesheet arrives; the stylesheet takes over on load.
  var root = document.documentElement.style;
  root.backgroundColor = theme === "light" ? LIGHT : DARK;
  window.addEventListener(
    "load",
    function () {
      root.removeProperty("background-color");
    },
    { once: true },
  );
} catch (e) {
  // No storage (private browsing): the default dark theme applies.
}
