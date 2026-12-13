<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import { CONFIG, useAppStore } from "../stores/app.js";
import { formatDate, formatTime } from "../utils/reservations.js";

const props = defineProps({
  reservation: {
    type: Object,
    required: true,
  },
  allowCancel: {
    type: Boolean,
    default: false,
  },
  admin: {
    type: Boolean,
    default: false,
  },
  isNew: {
    type: Boolean,
    default: false,
  },
});
const emit = defineEmits(["cancel", "approve", "reject"]);
const appStore = useAppStore();
const now = ref(Date.now());
let timer;

const submittedAt = computed(() =>
  new Date(props.reservation.submittedAt || now.value).getTime(),
);
const remaining = computed(
  () => CONFIG.CANCEL_WINDOW_MINUTES * 60000 - (now.value - submittedAt.value),
);
const canCancel = computed(
  () =>
    props.allowCancel &&
    ["Pending", "Approved"].includes(props.reservation.status) &&
    remaining.value > 0,
);
const showCancel = computed(
  () =>
    props.allowCancel &&
    ["Pending", "Approved"].includes(props.reservation.status),
);
const countdown = computed(() => {
  if (remaining.value <= 0) return "Cancellation window ended";
  const minutes = Math.floor(remaining.value / 60000);
  const seconds = Math.floor(remaining.value / 1000) % 60;
  return `Time left to cancel: ${minutes}:${String(seconds).padStart(2, "0")}`;
});
const statusClass = computed(
  () => `status-${String(props.reservation.status).toLowerCase()}`,
);
const person = computed(() => appStore.userById(props.reservation.userId));
const roleLine = computed(() => {
  if (props.reservation.role)
    return `${props.reservation.role}${
      props.reservation.organization
        ? ` · ${props.reservation.organization}`
        : ""
    }`;
  const role = person.value?.role || "Staff";
  return `${role}${
    person.value?.organization ? ` · ${person.value.organization}` : ""
  }`;
});

onMounted(() => {
  if (props.allowCancel) timer = window.setInterval(() => (now.value = Date.now()), 1000);
});
onUnmounted(() => {
  if (timer) window.clearInterval(timer);
});
</script>

<template>
  <article class="list-row">
    <div>
      <div v-if="admin && isNew" class="new-mark">New request</div>
      <h3>{{ reservation.eventName }}</h3>
      <p>
        <strong>{{ formatDate(reservation.date) }}</strong>
        · {{ formatTime(reservation.startTime) }}–{{ formatTime(reservation.endTime) }}
      </p>
      <p v-if="admin && person">
        Requested by {{ person.name }} · {{ person.email }}
      </p>
      <p class="role-line">{{ roleLine }}</p>
      <p v-if="reservation.purpose">{{ reservation.purpose }}</p>
      <p v-if="reservation.rejectionReason">
        <strong>Admin reason:</strong> {{ reservation.rejectionReason }}
      </p>
      <p v-if="reservation.conflicting" class="inline-error">
        This request conflicts with another approved reservation.
      </p>
      <div v-if="admin && reservation.status === 'Pending'" class="toolbar row-actions">
        <button
          class="primary-button"
          type="button"
          @click="emit('approve', reservation.id)"
        >
          Approve
        </button>
        <button
          class="danger-button"
          type="button"
          @click="emit('reject', reservation.id)"
        >
          Reject
        </button>
      </div>
    </div>
    <div class="list-row-side">
      <span class="status-badge" :class="statusClass">{{ reservation.status }}</span>
      <template v-if="showCancel">
        <button
          v-if="canCancel"
          class="danger-button"
          type="button"
          @click="emit('cancel', reservation.id)"
        >
          Cancel
        </button>
        <button
          v-else
          class="danger-button"
          type="button"
          disabled
          :title="`The cancellation window ended ${CONFIG.CANCEL_WINDOW_MINUTES} minutes after submission.`"
        >
          Cancel
        </button>
        <small class="cancel-countdown" aria-live="polite">{{ countdown }}</small>
      </template>
    </div>
  </article>
</template>
