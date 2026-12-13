<script setup>
import { computed } from "vue";
import { RouterLink } from "vue-router";
import PageHeading from "../components/PageHeading.vue";
import ReservationCard from "../components/ReservationCard.vue";
import { useAppStore } from "../stores/app.js";
import {
  isQueueReservation,
  reservationDuration,
} from "../utils/reservations.js";

const appStore = useAppStore();
const user = computed(() => appStore.currentUser);
const mine = computed(() =>
  appStore.reservations.filter((reservation) => reservation.userId === user.value?.id),
);
const nextReservation = computed(
  () =>
    mine.value
      .filter((reservation) => reservation.status === "Approved")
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
const firstName = computed(() => user.value?.name.split(" ")[0] || "there");
</script>

<template>
  <PageHeading
    eyebrow="Your space"
    :title="`Welcome, ${firstName}`"
    description="Manage auditorium requests and keep track of your events."
  />
  <div class="grid grid-3" aria-label="Reservation summary">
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
      <ReservationCard v-if="nextReservation" :reservation="nextReservation" />
      <div v-else class="empty-state">
        <strong>No upcoming reservation</strong>
        Ready to plan your next event?<br />
        <RouterLink
          class="primary-button"
          style="margin-top: 14px"
          :to="{ name: 'user-reservation' }"
        >
          Reserve →
        </RouterLink>
      </div>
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
      <div v-else class="empty-state">
        Your recent activity will appear here.
      </div>
      <p v-if="recentHistory.length" style="margin: 15px 0 0">
        <RouterLink :to="{ name: 'user-reservations', hash: '#past-reservations' }">
          View all past reservations →
        </RouterLink>
      </p>
    </section>
  </div>
</template>
