<script setup>
import { computed, reactive, ref } from "vue";
import PageHeading from "../components/PageHeading.vue";
import { useAppStore } from "../stores/app.js";
import { formatDate } from "../utils/reservations.js";

const appStore = useAppStore();
const profile = computed(() => appStore.currentUser);
const memberSince = computed(() =>
  formatDate((profile.value?.createdAt || "").slice(0, 10)),
);
const password = reactive({ current: "", next: "", confirm: "" });
const errorMessage = ref("");
const successMessage = ref("");

function changePassword() {
  errorMessage.value = "";
  successMessage.value = "";
  if (password.current !== profile.value?.password) {
    errorMessage.value = "Current password is incorrect.";
    return;
  }
  if (password.next.length < 8 || password.next !== password.confirm) {
    errorMessage.value =
      password.next.length < 8
        ? "New password must be at least 8 characters."
        : "New passwords do not match.";
    return;
  }
  try {
    profile.value.password = password.next;
    appStore.log(
      profile.value.name,
      "Password changed",
      "Password changed in profile",
    );
    successMessage.value = "Password updated successfully.";
    password.current = "";
    password.next = "";
    password.confirm = "";
  } catch (error) {
    errorMessage.value = `Could not save your password: ${error.message}`;
  }
}
</script>

<template>
  <PageHeading
    eyebrow="Account"
    title="Admin profile"
    description="Your account details."
    role="Admin"
  />
  <section v-if="profile" class="card">
    <div class="profile-summary">
      <span class="profile-avatar avatar-small">{{ profile.name.charAt(0) }}</span>
      <div>
        <h2>{{ profile.name }}</h2>
        <p class="muted">{{ profile.email }}</p>
        <p class="role-line">Admin · Member since {{ memberSince }}</p>
        <span
          class="status-badge"
          :class="`status-${String(profile.accountStatus || 'Active').toLowerCase()}`"
        >
          {{ profile.accountStatus || "Active" }}
        </span>
      </div>
    </div>
  </section>
  <section v-if="profile?.password" class="card">
    <h2>Change password</h2>
    <form class="form-stack" @submit.prevent="changePassword">
      <label class="field">
        Current password
        <input
          v-model="password.current"
          type="password"
          required
          autocomplete="current-password"
        />
      </label>
      <label class="field">
        New password
        <input
          v-model="password.next"
          type="password"
          minlength="8"
          required
          autocomplete="new-password"
        />
      </label>
      <label class="field">
        Confirm new password
        <input
          v-model="password.confirm"
          type="password"
          required
          autocomplete="new-password"
        />
      </label>
      <p v-if="errorMessage" class="inline-error" role="alert">
        {{ errorMessage }}
      </p>
      <p v-if="successMessage" class="message" role="status">
        {{ successMessage }}
      </p>
      <button class="primary-button" type="submit">Update password →</button>
    </form>
  </section>
  <section v-else-if="profile" class="card">
    <h2>Change password</h2>
    <p class="muted">
      Password changes for API accounts are not available in this frontend.
      Contact your system administrator to update your account password.
    </p>
  </section>
</template>
