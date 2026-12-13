<script setup>
import { computed, ref } from "vue";
import PageHeading from "../components/PageHeading.vue";
import { useAppStore } from "../stores/app.js";
import { formatDate, localDay } from "../utils/reservations.js";

const appStore = useAppStore();
const monthOffset = ref(0);
const selectedDate = ref("");
const availability = ref("available");
const note = ref("");
const message = ref("");
const errorMessage = ref("");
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
const days = computed(() => {
  const year = month.value.getFullYear();
  const monthIndex = month.value.getMonth();
  const start = new Date(year, monthIndex, 1).getDay();
  const count = new Date(year, monthIndex + 1, 0).getDate();
  const cells = Array.from({ length: start }, (_, index) => ({
    key: `blank-${index}`,
    blank: true,
  }));
  for (let number = 1; number <= count; number += 1) {
    const date = localDay(new Date(year, monthIndex, number));
    const block = appStore.blockedDates.find((item) => item.date === date);
    const reservations = appStore.reservations.filter(
      (item) =>
        item.date === date && ["Approved", "Pending"].includes(item.status),
    );
    cells.push({
      key: date,
      date,
      number,
      block,
      reservationCount: reservations.length,
      className: block ? "blocked" : reservations.length ? "reserved" : "",
      label: block
        ? "Blocked"
        : reservations.length
          ? `${reservations.length} request(s)`
          : "Available",
    });
  }
  return cells;
});
const currentBlock = computed(
  () => appStore.blockedDates.find((item) => item.date === selectedDate.value) || null,
);

function openDate(date) {
  selectedDate.value = date;
  availability.value = currentBlock.value ? "blocked" : "available";
  note.value = currentBlock.value?.note || "";
  message.value = "";
  errorMessage.value = "";
}

function closeDialog() {
  selectedDate.value = "";
}

function saveDate() {
  const date = selectedDate.value;
  const trimmedNote = note.value.trim();
  try {
    appStore.blockedDates = appStore.blockedDates.filter(
      (item) => item.date !== date,
    );
    if (availability.value === "blocked")
      appStore.blockedDates.push({ date, note: trimmedNote });
    appStore.log(
      appStore.currentUser.name,
      availability.value === "blocked" ? "Date blocked" : "Date unblocked",
      date + (trimmedNote ? ` · ${trimmedNote}` : ""),
    );
    message.value =
      availability.value === "blocked" ? "Date blocked." : "Date unblocked.";
    closeDialog();
  } catch (error) {
    errorMessage.value = `Could not save this availability change: ${error.message}`;
  }
}
</script>

<template>
  <PageHeading
    eyebrow="Availability"
    title="Calendar"
    description="Select a date to mark it available or blocked."
    role="Admin"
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
      <span v-for="day in days.filter((item) => item.blank)" :key="day.key" />
      <button
        v-for="day in days.filter((item) => !item.blank)"
        :key="day.key"
        class="calendar-day"
        :class="day.className"
        type="button"
        :title="day.block?.note || day.label"
        @click="openDate(day.date)"
      >
        <strong>{{ day.number }}</strong>
        <small>{{ day.label }}</small>
      </button>
    </div>
  </section>
  <p v-if="message" class="message" role="status">{{ message }}</p>

  <div
    v-if="selectedDate"
    class="modal-backdrop"
    role="presentation"
    @click.self="closeDialog"
  >
    <section
      class="modal-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="date-dialog-title"
    >
      <h2 id="date-dialog-title">{{ formatDate(selectedDate) }}</h2>
      <form class="form-stack" @submit.prevent="saveDate">
        <label class="field">
          Availability
          <select v-model="availability">
            <option value="available">Available</option>
            <option value="blocked">Blocked</option>
          </select>
        </label>
        <label class="field">
          Optional note
          <textarea v-model="note" />
        </label>
        <p v-if="errorMessage" class="inline-error" role="alert">
          {{ errorMessage }}
        </p>
        <div class="modal-actions">
          <button class="secondary-button" type="button" @click="closeDialog">
            Cancel
          </button>
          <button class="primary-button" type="submit">Save changes</button>
        </div>
      </form>
    </section>
  </div>
</template>
