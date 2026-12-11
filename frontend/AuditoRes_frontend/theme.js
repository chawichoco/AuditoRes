/* AuditoRes theme toggle (light / dark) */
(function () {
  "use strict";
  var KEY = "auditores.theme";
  var root = document.documentElement;

  function saved() {
    try {
      var value = localStorage.getItem(KEY);
      return value === "dark" || value === "light" ? value : null;
    } catch (e) {
      return null;
    }
  }
  function apply(theme) {
    root.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute("content", theme);
  }

  // Apply before first paint so there is no flash of the wrong theme.
  apply(saved() || "light");

  var SUN =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

  function paint(button) {
    var dark = root.getAttribute("data-theme") === "dark";
    // In dark mode the button offers the way back to light, and vice versa.
    button.innerHTML = dark ? SUN : MOON;
    var label = dark ? "Switch to light mode" : "Switch to dark mode";
    button.setAttribute("aria-label", label);
    button.setAttribute("title", label);
    button.setAttribute("aria-pressed", dark ? "true" : "false");
  }

  function build() {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "theme-toggle";
    button.id = "theme-toggle";
    paint(button);
    button.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      apply(next);
      try {
        localStorage.setItem(KEY, next);
      } catch (e) {}
      paint(button);
    });
    return button;
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (document.getElementById("theme-toggle")) return;
    var button = build();
    var bar = document.querySelector(".topbar");
    if (bar) {
      var chip = bar.querySelector(".user-chip");
      bar.insertBefore(button, chip || bar.querySelector(".logout-button"));
    } else {
      // Sign-in, register and password pages have no navbar.
      button.classList.add("theme-toggle-floating");
      document.body.appendChild(button);
    }
  });
})();
