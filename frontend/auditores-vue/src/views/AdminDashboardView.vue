<script setup>
import { computed } from "vue";
import PageHeading from "../components/PageHeading.vue";
import { useAppStore } from "../stores/app.js";

const appStore = useAppStore();
const statuses = ["Approved", "Cancelled", "Pending"];
const reservations = computed(() => appStore.reservations);
const statusCounts = computed(() =>
  statuses.map((status) => ({
    label: status,
    count: reservations.value.filter((item) => item.status === status).length,
  })),
);
const year = new Date().getFullYear();
const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const monthlyCounts = computed(() => {
  const counts = Array(12).fill(0);
  for (const reservation of reservations.value) {
    const submitted = new Date(
      reservation.submittedAt || `${reservation.date}T12:00:00`,
    );
    if (!Number.isNaN(submitted.getTime()) && submitted.getFullYear() === year)
      counts[submitted.getMonth()] += 1;
  }
  return counts;
});
const monthlyMax = computed(() => Math.max(1, ...monthlyCounts.value));
const monthlyTotal = computed(() =>
  monthlyCounts.value.reduce((sum, count) => sum + count, 0),
);
</script>

<template>
  <PageHeading
    eyebrow="Admin workspace"
    title="Dashboard"
    description="A clear view of current auditorium activity."
    role="Admin"
  />
  <div class="grid grid-3" aria-label="Reservation summary">
    <div v-for="item in statusCounts" :key="item.label" class="stat-card">
      <span class="stat-label">{{ item.label }}</span>
      <strong class="stat-value">{{ item.count }}</strong>
    </div>
  </div>
  <section class="card chart-card">
    <h2>Reservations per month · {{ year }}</h2>
    <p class="muted card-note">
      {{ monthlyTotal }} {{ monthlyTotal === 1 ? "reservation" : "reservations" }}
      submitted this year.
    </p>
    <div
      class="chart"
      role="img"
      :aria-label="`Bar chart of reservations submitted in each month of ${year}`"
    >
      <div v-for="(value, index) in monthlyCounts" :key="monthNames[index]" class="chart-col">
        <div class="chart-bar-wrap" :style="{ '--h': `${(value / monthlyMax) * 100}%` }">
          <span class="chart-value" :class="{ 'is-zero': !value }">{{ value }}</span>
          <div
            class="chart-bar"
            :class="{ 'is-zero': !value }"
            :title="`${monthNames[index]}: ${value}`"
          />
        </div>
        <small :title="monthNames[index]">{{ monthNames[index].slice(0, 3) }}</small>
      </div>
    </div>
  </section>
</template>
