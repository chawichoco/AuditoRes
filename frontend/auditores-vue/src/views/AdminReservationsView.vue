<script setup>
import { computed, onMounted, ref } from "vue";
import AdminReservationDecisionModal from "../components/AdminReservationDecisionModal.vue";
import PageHeading from "../components/PageHeading.vue";
import ReservationCard from "../components/ReservationCard.vue";
import ReservationTimeline from "../components/ReservationTimeline.vue";
import { useAppStore } from "../stores/app.js";
import { isQueueReservation } from "../utils/reservations.js";

const appStore = useAppStore();
const search = ref("");
const statusFilter = ref("");
const userFilter = ref("");
const dateFilter = ref("");
const newReservationIds = ref([]);
const decision = ref(null);
const notice = ref("");

const reservations = computed(() => appStore.reservations);
const users = computed(() => appStore.users.filter((user) => !user.isAdmin));
const filteredReservations = computed(() => {
  const query = search.value.trim().toLowerCase();
  return reservations.value.filter((reservation) => {
    const user = appStore.userById(reservation.userId);
    const matchesText =
      !query ||
      [
        reservation.eventName,
        reservation.purpose,
        user?.name,
        user?.email,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    return (
      matchesText &&
      (!statusFilter.value || reservation.status === statusFilter.value) &&
      (!userFilter.value || String(reservation.userId) === userFilter.value) &&
      (!dateFilter.value || reservation.date === dateFilter.value)
    );
  });
});
const currentReservations = computed(() =>
  filteredReservations.value
    .filter(isQueueReservation)
    .sort((a, b) => {
      const aIsNew = newReservationIds.value.includes(a.id);
      const bIsNew = newReservationIds.value.includes(b.id);
      if (aIsNew !== bIsNew) return aIsNew ? -1 : 1;
      return (
        new Date(b.submittedAt || 0).getTime() -
        new Date(a.submittedAt || 0).getTime()
      );
    }),
);
const pastReservations = computed(() =>
  filteredReservations.value
    .filter((reservation) => !isQueueReservation(reservation))
    .sort(
      (a, b) => b.date.localeCompare(a.date),
    ),
);
const statusOptions = ["Pending", "Approved", "Rejected", "Cancelled", "Completed"];
const hasFilters = computed(
  () =>
    Boolean(search.value.trim()) ||
    Boolean(statusFilter.value) ||
    Boolean(userFilter.value) ||
    Boolean(dateFilter.value),
);

onMounted(() => {
  const newlySubmitted = reservations.value.filter(
    (reservation) => reservation.newForAdmin,
  );
  newReservationIds.value = newlySubmitted.map((reservation) => reservation.id);
  if (newlySubmitted.length) {
    newlySubmitted.forEach((reservation) => {
      reservation.newForAdmin = false;
    });
    appStore.persist();
  }
});

function openDecision(type, reservationId) {
  decision.value = { type, reservationId };
}

function completeDecision(message) {
  notice.value = message;
  decision.value = null;
}
</script>

<template>
  <PageHeading
    eyebrow="Administration"
    title="Reservations"
    description="Review new requests, manage decisions and look back at past reservations."
    role="Admin"
  />
  <p v-if="notice" class="message" role="status">{{ notice }}</p>
  <section class="card">
    <div>
      <h2>Filter reservations</h2>
      <div class="filter-grid">
        <label class="field">
          Search
          <input
            v-model="search"
            type="search"
            placeholder="Event, purpose, user or email"
          />
        </label>
        <label class="field">
          Status
          <select v-model="statusFilter">
            <option value="">All statuses</option>
            <option v-for="status in statusOptions" :key="status" :value="status">
              {{ status }}
            </option>
          </select>
        </label>
        <label class="field">
          User
          <select v-model="userFilter">
            <option value="">All users</option>
            <option v-for="user in users" :key="user.id" :value="String(user.id)">
              {{ user.name }}
            </option>
          </select>
        </label>
        <label class="field">
          Date
          <input v-model="dateFilter" type="date" />
        </label>
      </div>
    </div>
  </section>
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
          :admin="true"
          :is-new="newReservationIds.includes(reservation.id)"
          @approve="openDecision('approve', $event)"
          @reject="openDecision('reject', $event)"
        />
      </div>
      <div v-else class="empty-state">
        <strong>No current reservations</strong>
        {{
          hasFilters
            ? "Nothing here matches your filters."
            : "There are no pending or upcoming reservations."
        }}
      </div>
    </section>
    <section id="past-reservations" class="card">
      <h2>
        Past reservations
        <span class="count-pill">{{ pastReservations.length }}</span>
      </h2>
      <p class="muted card-note">
        Completed, rejected and cancelled requests, and anything dated before today.
      </p>
      <ReservationTimeline
        :reservations="pastReservations"
        :admin="true"
        :show-feedback="false"
        empty-title="No past reservations"
        :empty-text="
          hasFilters
            ? 'Nothing here matches your filters.'
            : 'Completed and closed requests will appear here.'
        "
        @approve="openDecision('approve', $event)"
        @reject="openDecision('reject', $event)"
      />
    </section>
  </div>

  <AdminReservationDecisionModal
    v-if="decision"
    :reservation-id="String(decision.reservationId)"
    :decision-type="decision.type"
    @close="decision = null"
    @completed="completeDecision"
  />
</template>
