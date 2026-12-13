<script setup>
import { computed } from "vue";
import { useThemeStore } from "../stores/theme.js";

const props = defineProps({
  floating: {
    type: Boolean,
    default: false,
  },
});
const themeStore = useThemeStore();
const isDark = computed(() => themeStore.value === "dark");
const label = computed(() =>
  isDark.value ? "Switch to light mode" : "Switch to dark mode",
);
</script>

<template>
  <button
    type="button"
    class="theme-toggle"
    :class="{ 'theme-toggle-floating': props.floating }"
    :aria-label="label"
    :title="label"
    :aria-pressed="isDark"
    @click="themeStore.toggleTheme"
  >
    <svg
      v-if="isDark"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path
        d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
      />
    </svg>
    <svg
      v-else
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  </button>
</template>
