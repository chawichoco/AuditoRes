<script setup>
import { computed, reactive, ref } from "vue";
import PageHeading from "../components/PageHeading.vue";
import ReservationCard from "../components/ReservationCard.vue";
import { useAppStore } from "../stores/app.js";
import {
  formatDate,
  isQueueReservation,
  reservationDuration,
} from "../utils/reservations.js";

const appStore = useAppStore();
const target = computed(() => appStore.currentUser);
const mine = computed(() =>
  appStore.reservations.filter(
    (reservation) => reservation.userId === target.value?.id,
  ),
);
const currentReservation = computed(
  () =>
    mine.value
      .filter(
        (reservation) =>
          reservation.status === "Approved" &&
          isQueueReservation(reservation),
      )
      .sort((a, b) => a.date.localeCompare(b.date))[0] || null,
);
const recentHistory = computed(() =>
  mine.value
    .filter((reservation) => !isQueueReservation(reservation))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3),
);
const hoursBooked = computed(() =>
  mine.value
    .filter((reservation) =>
      ["Completed", "Approved"].includes(reservation.status),
    )
    .reduce((sum, reservation) => sum + reservationDuration(reservation), 0),
);
const completedEvents = computed(
  () =>
    mine.value.filter((reservation) => reservation.status === "Completed")
      .length,
);
const password = reactive({
  current: "",
  next: "",
  confirm: "",
});
const passwordError = ref("");
const passwordMessage = ref("");
const memberSince = computed(() =>
  formatDate((target.value?.createdAt || "").slice(0, 10)),
);
const roleLine = computed(
  () =>
    `${target.value?.role || "Staff"}${
      target.value?.organization ? ` · ${target.value.organization}` : ""
    }`,
);

function changePassword() {
  passwordError.value = "";
  passwordMessage.value = "";
  if (password.current !== target.value.password) {
    passwordError.value = "Current password is incorrect.";
    return;
  }
  if (password.next.length < 8 || password.next !== password.confirm) {
    passwordError.value =
      password.next.length < 8
        ? "New password must be at least 8 characters."
        : "New passwords do not match.";
    return;
  }
  target.value.password = password.next;
  appStore.log(
    target.value.name,
    "Password changed",
    "Password changed in profile",
  );
  appStore.persist();
  passwordMessage.value = "Password updated successfully.";
  password.current = "";
  password.next = "";
  password.confirm = "";
}
</script>

<template>
  <PageHeading
    eyebrow="Your account"
    title="My profile"
    description="Your account details and reservation activity."
  />
  <section class="card">
    <div style="display: flex; align-items: center; gap: 18px">
      <span class="profile-avatar avatar-small">
        {{ target.name.charAt(0) }}
      </span>
      <div>
        <h2 style="margin: 0">{{ target.name }}</h2>
        <p class="muted" style="margin: 4px 0">{{ target.email }}</p>
        <p class="role-line">
          {{ roleLine }} · Member since {{ memberSince }}
        </p>
        <span
          class="status-badge"
          :class="`status-${String(target.accountStatus || 'Active').toLowerCase()}`"
        >
          {{ target.accountStatus || "Active" }}
        </span>
        <p
          v-if="target.restrictionReason"
          class="inline-error"
          style="margin-top: 10px"
        >
          <strong>Account restriction:</strong>
          {{ target.restrictionReason }}
          <template v-if="target.banUntil">
            · Ban ends {{ formatDate(target.banUntil) }}
          </template>
        </p>
      </div>
    </div>
  </section>

  <div class="grid grid-3" style="margin-top: 16px">
    <div class="stat-card">
      <span class="stat-label">Reservations</span>
      <strong class="stat-value">{{ mine.length }}</strong>
    </div>
    <div class="stat-card">
      <span class="stat-label">Hours booked</span>
      <strong class="stat-value">{{ hoursBooked }}</strong>
    </div>
    <div class="stat-card">
      <span class="stat-label">Events held</span>
      <strong class="stat-value">{{ completedEvents }}</strong>
    </div>
  </div>

  <div class="grid grid-2">
    <section class="card">
      <h2>Current reservation</h2>
      <ReservationCard
        v-if="currentReservation"
        :reservation="currentReservation"
      />
      <div v-else class="empty-state">No current reservation.</div>
    </section>
    <section class="card">
      <h2>Recent history</h2>
      <div v-if="recentHistory.length" class="list">
        <ReservationCard
          v-for="reservation in recentHistory"
          :key="reservation.id"
          :reservation="reservation"
        />
      </div>
      <div v-else class="empty-state">No recent reservation history.</div>
    </section>
  </div>

  <section class="card">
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
      <p v-if="passwordError" class="inline-error" role="alert">
        {{ passwordError }}
      </p>
      <p v-if="passwordMessage" class="message" role="status">
        {{ passwordMessage }}
      </p>
      <button class="primary-button" type="submit">Update password →</button>
    </form>
  </section>
</template>
