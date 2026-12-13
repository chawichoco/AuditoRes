<script setup>
import { computed } from "vue";
import { useRoute } from "vue-router";
import ThemeToggle from "../components/ThemeToggle.vue";

const route = useRoute();
const isLogin = computed(() => route.meta.pageType === "login");
const isRegister = computed(() => route.meta.pageType === "register");
</script>

<template>
  <main
    class="auth-shell"
    :class="
      isLogin
        ? 'login-shell'
        : route.meta.pageType === 'forgot'
          ? 'forgot-shell'
          : 'register-shell'
    "
  >
    <aside v-if="isLogin" class="auth-aside login-aside">
      <div class="auth-logo">
        <span class="brand-logo">
          <img src="/CCISLOGO.png" alt="CCIS logo" />
        </span>
        <span>
          <strong class="brand-name">Audito<span>Res</span></strong>
          <small class="brand-caption">CCIS Auditorium Reservation System</small>
        </span>
      </div>
      <div>
        <p class="eyebrow">YOUR EVENT, YOUR SPACE</p>
        <h1>Make every moment memorable.</h1>
        <p>Reserve the CCIS Auditorium for your next gathering.</p>
      </div>
      <small class="muted">A simple way to bring your campus community together.</small>
    </aside>

    <section class="auth-content">
      <div class="auth-card">
        <p class="eyebrow">{{ isLogin ? "ACCOUNT ACCESS" : isRegister ? "NEW ACCOUNT" : "RESET PASSWORD" }}</p>
        <h2>{{ route.meta.title }}</h2>
        <p class="muted">
          The {{ isLogin ? "sign-in" : isRegister ? "registration" : "password recovery" }}
          form is coming in Phase 2.
        </p>
        <div class="auth-links">
          <RouterLink v-if="!isLogin" :to="{ name: 'login' }">Back to login</RouterLink>
          <RouterLink v-if="isLogin" :to="{ name: 'register' }">Create account</RouterLink>
          <RouterLink v-if="isLogin" :to="{ name: 'forgot-password' }">Forgot password?</RouterLink>
        </div>
      </div>
    </section>
  </main>
  <ThemeToggle floating />
</template>
