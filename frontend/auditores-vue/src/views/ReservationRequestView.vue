<script setup>
import { computed, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import PageHeading from "../components/PageHeading.vue";
import { CONFIG, useAppStore } from "../stores/app.js";
import {
  cancellationWarnings,
  formatDate,
  formatTime,
  localDay,
} from "../utils/reservations.js";

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const form = reactive({
  eventName: "",
  role: "Staff",
  organization: "",
  date: "",
  startTime: "",
  endTime: "",
  purpose: "",
});
const formError = ref("");
const formMessage = ref("");
const startTimes = [];
for (let hour = CONFIG.OPENING_HOUR; hour < CONFIG.CLOSING_HOUR; hour += 1) {
  for (let minutes = 0; minutes < 60; minutes += 30) {
    startTimes.push(
      `${String(hour).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
    );
  }
}
const endTimes = [...startTimes, "22:00"];
const selectedDateLabel = computed(() =>
  form.date ? formatDate(form.date) : "Choose a date from Calendar",
);
const isOrganization = computed(() => form.role === "Organization");
const currentBlock = computed(() =>
  appStore.blockedDates.find((item) => item.date === form.date),
);
const startMinutes = computed(() => {
  if (!form.startTime) return -1;
  const [hours, minutes] = form.startTime.split(":").map(Number);
  return hours * 60 + minutes;
});
const userId = computed(() => appStore.currentUser?.id);

function isPastTime(time) {
  return (
    form.date === localDay(new Date()) &&
    new Date(`${form.date}T${time}:00`).getTime() <= Date.now()
  );
}

function startTimeDisabled(time) {
  return (
    appStore.reservations.some(
      (reservation) =>
        reservation.date === form.date &&
        ["Pending", "Approved"].includes(reservation.status) &&
        time >= reservation.startTime &&
        time < reservation.endTime,
    ) || isPastTime(time)
  );
}

function endTimeDisabled(time) {
  const [hours, minutes] = time.split(":").map(Number);
  const totalMinutes = hours * 60 + minutes;
  return (
    isPastTime(time) ||
    startMinutes.value < 0 ||
    totalMinutes < startMinutes.value + CONFIG.MIN_DURATION_HOURS * 60
  );
}

function validRouteDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return "";
  const date = new Date(`${value}T00:00:00`);
  return !Number.isNaN(date.getTime()) && localDay(date) === value ? value : "";
}

function applyRouteDate(value) {
  form.date = validRouteDate(value);
  form.startTime = "";
  form.endTime = "";
}

applyRouteDate(route.query.date);
watch(
  () => route.query.date,
  (value) => applyRouteDate(value),
);

watch(
  () => form.date,
  () => {
    form.startTime = "";
    form.endTime = "";
  },
);
watch(
  () => form.startTime,
  () => {
    form.endTime = "";
  },
);

function submitReservation() {
  formError.value = "";
  formMessage.value = "";
  const date = form.date;
  const start = form.startTime;
  const end = form.endTime;
  const now = new Date();
  const dateObject = new Date(`${date}T00:00:00`);
  const blocked = currentBlock.value;
  let error = "";

  if (!date) error = "Choose an available reservation date.";
  else if (Number.isNaN(dateObject.getTime()) || date < localDay(now))
    error = "Past dates cannot be reserved.";
  else if (blocked)
    error =
      "This date is blocked by the administrator" +
      (blocked.note ? `: ${blocked.note}` : "") +
      ".";
  else if (!start || !end) error = "Choose a start and end time.";
  else if (
    start < `${String(CONFIG.OPENING_HOUR).padStart(2, "0")}:00` ||
    end > `${String(CONFIG.CLOSING_HOUR).padStart(2, "0")}:00`
  )
    error = "Reservations are allowed between 8:00 AM and 10:00 PM.";
  else {
    const [startHour, startMinute] = start.split(":").map(Number);
    const [endHour, endMinute] = end.split(":").map(Number);
    if (
      endHour * 60 +
        endMinute -
        (startHour * 60 + startMinute) <
      CONFIG.MIN_DURATION_HOURS * 60
    )
      error =
        `Reservation duration must be at least ${CONFIG.MIN_DURATION_HOURS} hour(s), ` +
        "and the end must be after the start.";
  }
  if (
    !error &&
    date === localDay(now) &&
    new Date(`${date}T${start}:00`).getTime() <= now.getTime()
  )
    error = "Past times cannot be reserved.";
  if (!error && isOrganization.value && !form.organization.trim())
    error = "Organization name is required.";
  if (error) {
    formError.value = error;
    return;
  }

  const conflict = appStore.overlap(date, start, end);
  if (conflict) {
    formError.value =
      `That time overlaps ${conflict.eventName} ` +
      `(${formatTime(conflict.startTime)}–${formatTime(conflict.endTime)}).`;
    return;
  }

  const result = appStore.saveReservation({
    userId: userId.value,
    eventName: form.eventName.trim(),
    date,
    startTime: start,
    endTime: end,
    purpose: form.purpose.trim(),
    role: form.role,
    organization: isOrganization.value ? form.organization.trim() : "",
  });
  if (!result.ok) {
    formError.value = result.blocked
      ? "This date was just blocked by the administrator. Please pick another date."
      : "This slot was just taken, please pick another time.";
    return;
  }

  router.push({ name: "user-reservations" });
}

function simulateRace() {
  const date = new Date();
  date.setDate(date.getDate() + 60);
  const requestedDate = localDay(date);
  const otherUser = appStore.users.find(
    (person) => !person.isAdmin && person.id !== userId.value,
  );
  if (!otherUser) {
    formMessage.value = "Race check could not find a second demo user.";
    return;
  }
  const request = {
    eventName: "Race check A",
    date: requestedDate,
    startTime: "18:00",
    endTime: "19:00",
    userId: userId.value,
    purpose: "Development race simulation",
  };
  const first = appStore.saveReservation({ ...request });
  const second = appStore.saveReservation({
    ...request,
    eventName: "Race check B",
    userId: otherUser.id,
  });
  formMessage.value =
    first.ok && !second.ok
      ? "Race check passed: first request saved; overlapping request rejected."
      : "Race check did not produce the expected result.";
}
</script>

<template>
  <PageHeading
    eyebrow="Plan an event"
    title="Request reservation"
    description="Pick an available date and time for your event."
  />
  <div class="grid grid-2">
    <div>
      <section class="card">
        <h2>Reservation details</h2>
        <p class="muted">
          Auditorium hours are 8:00 AM–10:00 PM. Minimum duration:
          {{ CONFIG.MIN_DURATION_HOURS }} hour(s).
        </p>
        <form class="form-stack" @submit.prevent="submitReservation">
          <label class="field">
            Event name
            <input
              v-model="form.eventName"
              name="eventName"
              required
              maxlength="100"
            />
          </label>
          <div class="field-row">
            <label class="field">
              Your role
              <select v-model="form.role" name="role">
                <option>Staff</option>
                <option>Instructor</option>
                <option>Organization</option>
              </select>
            </label>
            <label v-if="isOrganization" class="field">
              Organization name
              <input v-model="form.organization" name="organization" required />
            </label>
          </div>
          <label class="field">
            Date
            <span class="selected-date-box">
              <span>
                <span class="selected-date-label">Selected date</span>
                <strong>{{ selectedDateLabel }}</strong>
              </span>
              <RouterLink class="secondary-button" :to="{ name: 'user-calendar' }">
                {{ form.date ? "Change date" : "Choose date" }}
              </RouterLink>
            </span>
            <input v-model="form.date" type="hidden" name="date" required />
          </label>
          <div class="field-row">
            <label class="field">
              Start time
              <select v-model="form.startTime" name="startTime" required>
                <option value="">Choose start time</option>
                <option
                  v-for="time in startTimes"
                  :key="time"
                  :value="time"
                  :disabled="!form.date || startTimeDisabled(time)"
                >
                  {{ formatTime(time) }}
                </option>
              </select>
            </label>
            <label class="field">
              End time
              <select v-model="form.endTime" name="endTime" required>
                <option value="">Choose end time</option>
                <option
                  v-for="time in endTimes"
                  :key="time"
                  :value="time"
                  :disabled="endTimeDisabled(time)"
                >
                  {{ formatTime(time) }}
                </option>
              </select>
            </label>
          </div>
          <label class="field">
            Purpose
            <textarea
              v-model="form.purpose"
              name="purpose"
              required
              minlength="10"
              maxlength="500"
            />
          </label>
          <p v-if="formError" class="inline-error" role="alert">{{ formError }}</p>
          <p v-if="formMessage" class="message" role="status">{{ formMessage }}</p>
          <button class="primary-button" type="submit">Send request →</button>
        </form>
      </section>
      <button
        class="secondary-button"
        type="button"
        style="margin-top: 12px"
        @click="simulateRace"
      >
        Dev: simulate two near-simultaneous submissions
      </button>
      <p class="muted" style="font-size: var(--text-xs)">
        Demonstrates that the first saved overlapping request wins.
      </p>
    </div>
    <aside class="notice warning-panel">
      <h2>Take note!</h2>
      <p>Please review the cancellation warnings:</p>
      <ul class="warning-list">
        <li v-for="warning in cancellationWarnings()" :key="warning">
          {{ warning }}
        </li>
      </ul>
    </aside>
  </div>
</template>
