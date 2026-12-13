import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import router from "./router/index.js";
import { useAppStore } from "./stores/app.js";
import { useThemeStore } from "./stores/theme.js";
import "./style.css";

const pinia = createPinia();
const appStore = useAppStore(pinia);
const themeStore = useThemeStore(pinia);

appStore.$subscribe(
  () => appStore.persist(),
  { detached: true, flush: "sync" },
);
appStore.persist();
themeStore.applyTheme();

createApp(App).use(pinia).use(router).mount("#app");
