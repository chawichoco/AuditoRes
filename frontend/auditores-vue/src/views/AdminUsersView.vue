<script setup>
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import AdminReservationDecisionModal from "../components/AdminReservationDecisionModal.vue";
import AdminUserCard from "../components/AdminUserCard.vue";
import PageHeading from "../components/PageHeading.vue";
import ReservationCard from "../components/ReservationCard.vue";
import { CONFIG, useAppStore } from "../stores/app.js";
import { formatDate } from "../utils/reservations.js";

const appStore = useAppStore();
const search = ref("");
const selectedUserId = ref("");
const dialog = ref("");
const decision = ref(null);
const restrictionReason = ref("");
const errorMessage = ref("");
const notice = ref("");

const users = computed(() => appStore.users.filter((user) => !user.isAdmin));
const selectedUser = computed(
  () => appStore.userById(selectedUserId.value) || null,
);
const userReservations = computed(() =>
  appStore.reservations
    .filter((reservation) => reservation.userId === selectedUserId.value)
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        String(b.startTime).localeCompare(String(a.startTime)),
    ),
);
const filteredUsers = computed(() => {
  const query = search.value.trim().toLowerCase();
  return users.value.filter(
    (user) =>
      !query ||
      [user.name, user.email, user.organization]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
  );
});
const userCounts = computed(() => ({
  Total: users.value.length,
  Active: users.value.filter((user) => user.accountStatus === "Active").length,
  Warned: users.value.filter((user) => user.accountStatus === "Warned").length,
  Banned: users.value.filter((user) => user.accountStatus === "Banned").length,
}));
const restrictionAction = computed(() =>
  selectedUser.value?.accountStatus === "Warned" ? "ban" : "warn",
);
const restrictionLabel = computed(() =>
  restrictionAction.value === "ban"
    ? `Ban for ${CONFIG.BAN_LENGTH_MONTHS} months`
    : "Give warning",
);

function openUser(userId) {
  selectedUserId.value = userId;
  dialog.value = "user";
  errorMessage.value = "";
  notice.value = "";
}

function closeDialog() {
  dialog.value = "";
  selectedUserId.value = "";
  decision.value = null;
  errorMessage.value = "";
}

function openRestriction() {
  restrictionReason.value = "";
  errorMessage.value = "";
  dialog.value = "restriction";
}

function saveRestriction() {
  const user = selectedUser.value;
  const reason = restrictionReason.value.trim();
  if (!user) {
    errorMessage.value = "This user could not be found.";
    return;
  }
  if (reason.length < CONFIG.RESTRICTION_REASON_MIN_LENGTH) {
    errorMessage.value = `Please enter at least ${CONFIG.RESTRICTION_REASON_MIN_LENGTH} characters.`;
    return;
  }
  const action = restrictionAction.value;
  try {
    user.accountStatus = action === "ban" ? "Banned" : "Warned";
    user.restrictionReason = reason;
    if (action === "ban") {
      const banUntil = new Date();
      banUntil.setMonth(banUntil.getMonth() + CONFIG.BAN_LENGTH_MONTHS);
      user.banUntil = `${banUntil.getFullYear()}-${String(
        banUntil.getMonth() + 1,
      ).padStart(2, "0")}-${String(banUntil.getDate()).padStart(2, "0")}`;
    } else {
      delete user.banUntil;
    }
    appStore.log(
      appStore.currentUser?.name,
      action === "ban" ? "User banned" : "User warned",
      `${user.email} · ${reason}${user.banUntil ? ` · until ${user.banUntil}` : ""}`,
    );
    notice.value =
      action === "ban"
        ? `${user.name} was banned for ${CONFIG.BAN_LENGTH_MONTHS} months.`
        : `${user.name} was warned.`;
    closeDialog();
  } catch (error) {
    errorMessage.value = `Could not save this account action: ${error.message}`;
  }
}

function openReservationDecision(type, reservationId) {
  decision.value = { type, reservationId };
  dialog.value = "reservation-decision";
}

function completeReservationDecision(message) {
  notice.value = message;
  closeDialog();
}
</script>

<template>
  <PageHeading
    eyebrow="Administration"
    title="Users"
    description="Search accounts and review reservation histories."
    role="Admin"
  />
  <p class="admin-back-row">
    <RouterLink class="admin-back-link" :to="{ name: 'admin-applications' }">
      ← Back
    </RouterLink>
  </p>
  <p v-if="notice" class="message" role="status">{{ notice }}</p>
  <div class="grid grid-4" aria-label="User summary">
    <div v-for="(count, label) in userCounts" :key="label" class="stat-card">
      <span class="stat-label">{{ label }}</span>
      <strong class="stat-value">{{ count }}</strong>
    </div>
  </div>
  <section class="card section-stack">
    <div class="row-between">
      <div>
        <h2>Manage users</h2>
        <p class="muted">Select a user to view activity or manage account status.</p>
      </div>
      <label class="field user-search">
        Search users
        <input
          v-model="search"
          type="search"
          placeholder="Name, email or organization"
        />
      </label>
    </div>
    <div v-if="filteredUsers.length" class="grid grid-2">
      <AdminUserCard
        v-for="user in filteredUsers"
        :key="user.id"
        :user="user"
        @select="openUser"
      />
    </div>
    <div v-else class="empty-state">
      <strong>No users found</strong>
      Try a different name, email or organization.
    </div>
  </section>

  <div
    v-if="dialog === 'user' && selectedUser"
    class="modal-backdrop"
    role="presentation"
    @click.self="closeDialog"
  >
    <section
      class="modal-card modal-wide"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-detail-title"
    >
      <div class="row-between">
        <div>
          <h2 id="user-detail-title">{{ selectedUser.name }}</h2>
          <p class="muted">{{ selectedUser.email }}</p>
        </div>
        <span
          class="status-badge"
          :class="`status-${String(selectedUser.accountStatus || 'Active').toLowerCase()}`"
        >
          {{ selectedUser.accountStatus || "Active" }}
        </span>
      </div>
      <p class="role-line">
        {{ selectedUser.role || "Staff" }}
        <span v-if="selectedUser.organization"> · {{ selectedUser.organization }}</span>
        · Member since {{ formatDate((selectedUser.createdAt || "").slice(0, 10)) }}
      </p>
      <p v-if="selectedUser.restrictionReason" class="inline-error">
        <strong>Restriction reason:</strong> {{ selectedUser.restrictionReason }}
        <span v-if="selectedUser.banUntil">
          · Ban ends {{ formatDate(selectedUser.banUntil) }}
        </span>
      </p>
      <div class="modal-actions user-modal-actions">
        <button
          v-if="selectedUser.accountStatus !== 'Banned'"
          class="danger-button"
          type="button"
          @click="openRestriction"
        >
          {{ restrictionLabel }}
        </button>
        <button v-else class="secondary-button" type="button" disabled>
          Account already banned
        </button>
        <button class="secondary-button" type="button" @click="closeDialog">
          Close
        </button>
      </div>
      <section>
        <h3>Reservation history</h3>
        <div v-if="userReservations.length" class="list">
          <ReservationCard
            v-for="reservation in userReservations"
            :key="reservation.id"
            :reservation="reservation"
            :admin="true"
            @approve="openReservationDecision('approve', $event)"
            @reject="openReservationDecision('reject', $event)"
          />
        </div>
        <div v-else class="empty-state">This user has no reservations.</div>
      </section>
    </section>
  </div>

  <div
    v-if="dialog === 'restriction' && selectedUser"
    class="modal-backdrop"
    role="presentation"
    @click.self="closeDialog"
  >
    <section
      class="modal-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restriction-title"
    >
      <h2 id="restriction-title">{{ restrictionLabel }}?</h2>
      <p v-if="restrictionAction === 'ban'">
        {{ selectedUser.name }} will be unable to sign in until the ban expires.
      </p>
      <form class="form-stack" @submit.prevent="saveRestriction">
        <label class="field">
          Reason (at least {{ CONFIG.RESTRICTION_REASON_MIN_LENGTH }} characters)
          <textarea v-model="restrictionReason" required />
        </label>
        <p v-if="errorMessage" class="inline-error" role="alert">
          {{ errorMessage }}
        </p>
        <div class="modal-actions">
          <button class="secondary-button" type="button" @click="dialog = 'user'">
            Cancel
          </button>
          <button class="danger-button" type="submit">{{ restrictionLabel }}</button>
        </div>
      </form>
    </section>
  </div>

  <AdminReservationDecisionModal
    v-if="dialog === 'reservation-decision' && decision"
    :reservation-id="String(decision.reservationId)"
    :decision-type="decision.type"
    @close="dialog = 'user'"
    @completed="completeReservationDecision"
  />
</template>
