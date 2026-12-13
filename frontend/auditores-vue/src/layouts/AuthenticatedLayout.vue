<script setup>
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import ThemeToggle from "../components/ThemeToggle.vue";
import { useAppStore } from "../stores/app.js";

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const menuOpen = ref(false);
const isAdmin = computed(() => route.matched.some((record) => record.meta.role === "admin"));
const roleLabel = computed(() => (isAdmin.value ? "Admin" : "User"));
const menuLabel = computed(() => (menuOpen.value ? "Close menu" : "Open menu"));
const links = computed(() =>
  isAdmin.value
    ? [
        { label: "Dashboard", name: "admin-dashboard" },
        { label: "Reservations", name: "admin-reservations" },
        { label: "Calendar", name: "admin-calendar" },
        { label: "Feedback", name: "admin-feedback" },
        { label: "Administration", name: "admin-applications" },
        { label: "Profile", name: "admin-profile" },
      ]
    : [
        { label: "Dashboard", name: "user-dashboard" },
        { label: "Calendar", name: "user-calendar" },
        { label: "Request reservation", name: "user-reservation" },
        { label: "My reservations", name: "user-reservations" },
        { label: "My reviews", name: "user-reviews" },
        { label: "My profile", name: "user-profile" },
      ],
);
const userName = computed(() => appStore.currentUser?.name || roleLabel.value);
const avatar = computed(() => userName.value.trim().charAt(0).toUpperCase() || roleLabel.value[0]);

watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false;
  },
);

function logout() {
  appStore.logout();
  localStorage.removeItem("auditores.api-token");
  router.replace({ name: "login" });
}
</script>

<template>
  <header class="topbar">
    <RouterLink class="brand" :to="{ name: `${roleLabel.toLowerCase()}-dashboard` }">
      <span class="brand-logo">
        <img src="/CCISLOGO.png" alt="CCIS logo" />
      </span>
      <span>
        <span class="brand-name">Audito<span>Res</span></span>
        <small class="brand-caption">CCIS Auditorium Reservation System</small>
      </span>
    </RouterLink>

    <nav
      id="main-nav"
      class="main-nav"
      :class="{ open: menuOpen }"
      :aria-label="`${roleLabel} navigation`"
    >
      <RouterLink
        v-for="link in links"
        :key="link.name"
        class="nav-link"
        :to="{ name: link.name }"
        active-class="active"
      >
        {{ link.label }}
      </RouterLink>
      <button class="nav-link mobile-logout" type="button" @click="logout">
        Log out
      </button>
    </nav>

    <ThemeToggle />
    <span class="user-chip">
      <span class="avatar-small">{{ avatar }}</span>
      <span class="chip-name">{{ userName }}</span>
    </span>
    <button class="logout-button" type="button" @click="logout">Log out</button>
    <button
      class="menu-button"
      type="button"
      :aria-label="menuLabel"
      :aria-expanded="menuOpen"
      aria-controls="main-nav"
      @click="menuOpen = !menuOpen"
    >
      ☰
    </button>
  </header>
  <div
    class="mobile-scrim"
    :class="{ open: menuOpen }"
    aria-hidden="true"
    @click="menuOpen = false"
  />
  <main class="page-shell">
    <RouterView />
  </main>
</template>
