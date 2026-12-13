<script setup>
import { computed, reactive, ref } from "vue";
import PageHeading from "../components/PageHeading.vue";
import ReservationCard from "../components/ReservationCard.vue";
import ReservationTimeline from "../components/ReservationTimeline.vue";
import { CONFIG, useAppStore } from "../stores/app.js";
import {
  cancellationWarnings,
  isQueueReservation,
} from "../utils/reservations.js";

const appStore = useAppStore();
const filters = reactive({
  search: "",
  status: "All",
  from: "",
  to: "",
});
const cancelTargetId = ref("");
const cancelSuccess = ref("");
const userId = computed(() => appStore.currentUser?.id);
const filtering = computed(
  () =>
    filters.status !== "All" ||
    Boolean(filters.search) ||
    Boolean(filters.from) ||
    Boolean(filters.to),
);
const mine = computed(() =>
  appStore.reservations.filter(
    (reservation) =>
      reservation.userId === userId.value &&
      (filters.status === "All" || reservation.status === filters.status) &&
      reservation.eventName
        .toLowerCase()
        .includes(filters.search.toLowerCase()) &&
      (!filters.from || reservation.date >= filters.from) &&
      (!filters.to || reservation.date <= filters.to),
  ),
);
const currentReservations = computed(() =>
  mine.value
    .filter(isQueueReservation)
    .sort(
      (a, b) =>
        Number(a.status !== "Pending") - Number(b.status !== "Pending") ||
        a.date.localeCompare(b.date),
    ),
);
const pastReservations = computed(() =>
  mine.value
    .filter((reservation) => !isQueueReservation(reservation))
    .sort((a, b) => b.date.localeCompare(a.date)),
);
const cancelTarget = computed(
  () =>
    appStore.reservations.find(
      (reservation) =>
        reservation.id === cancelTargetId.value &&
        reservation.userId === userId.value,
    ) || null,
);

function requestCancel(id) {
  cancelError.value = "";
  cancelSuccess.value = "";
  cancelTargetId.value = id;
}

function closeCancelDialog() {
  cancelTargetId.value = "";
}

function confirmCancel() {
  const reservation = cancelTarget.value;
  const remaining = reservation
    ? CONFIG.CANCEL_WINDOW_MINUTES * 60000 -
      (Date.now() - new Date(reservation.submittedAt).getTime())
    : 0;
  if (
    !reservation ||
    !["Pending", "Approved"].includes(reservation.status) ||
    remaining <= 0
  ) {
    cancelSuccess.value = "The cancellation window has ended.";
    closeCancelDialog();
    return;
  }

  reservation.status = "Cancelled";
  reservation.cancelledAt = new Date().toISOString();
  appStore.log(
    appStore.currentUser.name,
    "Reservation cancelled",
    reservation.eventName,
  );
  cancelSuccess.value = "Reservation cancelled.";
  closeCancelDialog();
}
</script>

<template>
  <PageHeading
    eyebrow="Your activity"
    title="My reservations"
    description="Your current requests and past bookings, all in one place."
  />
  <p v-if="cancelSuccess" class="message" role="status">{{ cancelSuccess }}</p>
  <div class="toolbar reservation-toolbar">
    <input
      v-model="filters.search"
      type="search"
      placeholder="Search event name"
      aria-label="Search event name"
    />
    <select v-model="filters.status" aria-label="Filter by status">
      <option>All</option>
      <option>Pending</option>
      <option>Approved</option>
      <option>Rejected</option>
      <option>Cancelled</option>
      <option>Completed</option>
    </select>
    <label class="field date-filter-field">
      From
      <input v-model="filters.from" type="date" aria-label="From date" />
    </label>
    <label class="field date-filter-field">
      Until
      <input v-model="filters.to" type="date" aria-label="Until date" />
    </label>
  </div>

  <div class="section-stack">
    <section class="card">
      <h2>
        Current reservations
        <span class="count-pill">{{ currentReservations.length }}</span>
      </h2>
      <p class="muted card-note">
        Pending requests and approved reservations from today onward.
      </p>
      <div v-if="currentReservations.length" class="list">
        <ReservationCard
          v-for="reservation in currentReservations"
          :key="reservation.id"
          :reservation="reservation"
          allow-cancel
          @cancel="requestCancel"
        />
      </div>
      <div v-else class="empty-state">
        <strong>No current reservations</strong>
        <template v-if="filtering">Nothing here matches your filters.</template>
        <template v-else>
          You have no pending or upcoming reservations.
          <RouterLink :to="{ name: 'user-reservation' }">
            Request a reservation
          </RouterLink>.
        </template>
      </div>
    </section>

    <section id="past-reservations" class="card">
      <h2>
        Past reservations
        <span class="count-pill">{{ pastReservations.length }}</span>
      </h2>
      <p class="muted card-note">
        Completed, rejected and cancelled requests, and anything dated before
        today.
      </p>
      <ReservationTimeline
        :reservations="pastReservations"
        empty-title="No past reservations"
        :empty-text="
          filtering
            ? 'Nothing here matches your filters.'
            : 'Completed reservations and closed requests will appear here.'
        "
      />
    </section>
  </div>

  <div
    v-if="cancelTarget"
    class="modal-backdrop"
    role="presentation"
    @click.self="closeCancelDialog"
  >
    <section
      class="modal-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-title"
    >
      <h2 id="cancel-title">Cancel this reservation?</h2>
      <div class="notice">
        <strong>Cancellation warnings</strong>
        <ul class="warning-list">
          <li v-for="warning in cancellationWarnings()" :key="warning">
            {{ warning }}
          </li>
        </ul>
      </div>
      <div class="modal-actions">
        <button class="secondary-button" type="button" @click="closeCancelDialog">
          Keep reservation
        </button>
        <button class="danger-button" type="button" @click="confirmCancel">
          Cancel reservation
        </button>
      </div>
    </section>
  </div>
</template>
