<script setup>
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import PageHeading from "../components/PageHeading.vue";
import { useAppStore } from "../stores/app.js";
import { localDay } from "../utils/reservations.js";

const router = useRouter();
const appStore = useAppStore();
const monthOffset = ref(0);
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const month = computed(() => {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() + monthOffset.value);
  return date;
});

const monthTitle = computed(() =>
  month.value.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
);

const dayCells = computed(() => {
  const year = month.value.getFullYear();
  const monthIndex = month.value.getMonth();
  const firstDay = new Date(year, monthIndex, 1).getDay();
  const count = new Date(year, monthIndex + 1, 0).getDate();
  const today = localDay(new Date());
  const cells = Array.from({ length: firstDay }, (_, index) => ({
    key: `blank-${index}`,
    blank: true,
  }));

  for (let number = 1; number <= count; number += 1) {
    const date = localDay(new Date(year, monthIndex, number));
    const block = appStore.blockedDates.find((item) => item.date === date);
    const reservations = appStore.reservations.filter(
      (reservation) =>
        reservation.date === date &&
        ["Pending", "Approved"].includes(reservation.status),
    );
    cells.push({
      key: date,
      date,
      number,
      block,
      isPast: date < today,
      isReserved: reservations.length > 0,
      disabled: date < today || Boolean(block),
      label: block ? "Blocked" : reservations.length ? "Reserved" : "Available",
    });
  }
  return cells;
});

function chooseDate(date) {
  router.push({ name: "user-reservation", query: { date } });
}
</script>

<template>
  <PageHeading
    eyebrow="Availability"
    title="Calendar"
    description="Choose an open date to start planning your event."
  />
  <section class="card">
    <div class="calendar-head">
      <button
        class="secondary-button"
        type="button"
        aria-label="Previous month"
        @click="monthOffset -= 1"
      >
        ←
      </button>
      <h2>{{ monthTitle }}</h2>
      <button
        class="secondary-button"
        type="button"
        aria-label="Next month"
        @click="monthOffset += 1"
      >
        →
      </button>
    </div>
    <div class="calendar-grid">
      <div v-for="weekday in weekdays" :key="weekday" class="calendar-weekday">
        {{ weekday }}
      </div>
      <span v-for="cell in dayCells.filter((item) => item.blank)" :key="cell.key" />
      <button
        v-for="cell in dayCells.filter((item) => !item.blank)"
        :key="cell.key"
        class="calendar-day"
        :class="{
          blocked: cell.block,
          reserved: cell.isReserved && !cell.block,
        }"
        type="button"
        :disabled="cell.disabled"
        :title="cell.block?.note || cell.label"
        @click="chooseDate(cell.date)"
      >
        <strong>{{ cell.number }}</strong>
        <small>{{ cell.label }}</small>
      </button>
    </div>
    <p class="muted" style="margin: 14px 0 0">
      Blocked dates and dates with a conflicting reservation cannot be selected.
    </p>
  </section>
</template>
