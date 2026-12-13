import { defineStore } from "pinia";

const THEME_KEY = "auditores.theme";

function savedTheme() {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "dark" || value === "light" ? value : "light";
  } catch {
    return "light";
  }
}

export const useThemeStore = defineStore("theme", {
  state: () => ({ value: savedTheme() }),
  actions: {
    applyTheme() {
      document.documentElement.setAttribute("data-theme", this.value);
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute("content", this.value);
    },
    setTheme(theme) {
      if (theme !== "dark" && theme !== "light")
        throw new Error(`Unsupported theme: ${theme}`);
      this.value = theme;
      this.applyTheme();
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {
        // Keep the selected theme for this page even if storage is unavailable.
      }
    },
    toggleTheme() {
      this.setTheme(this.value === "dark" ? "light" : "dark");
    },
  },
});
