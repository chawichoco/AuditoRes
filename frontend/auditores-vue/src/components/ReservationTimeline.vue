<script setup>
import { computed } from "vue";
import FeedbackForm from "./FeedbackForm.vue";
import ReservationCard from "./ReservationCard.vue";
import { reservationHasEnded } from "../utils/reservations.js";

const props = defineProps({
  reservations: {
    type: Array,
    required: true,
  },
  emptyTitle: {
    type: String,
    default: "No past reservations yet",
  },
  emptyText: {
    type: String,
    default: "Completed reservations and past or closed requests will appear here.",
  },
  showFeedback: {
    type: Boolean,
    default: true,
  },
  admin: {
    type: Boolean,
    default: false,
  },
  newReservationIds: {
    type: Array,
    default: () => [],
  },
});
const emit = defineEmits(["approve", "reject"]);

const groups = computed(() => {
  const buckets = new Map();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (const reservation of props.reservations) {
    const reservationDate = new Date(`${reservation.date}T12:00:00`);
    const days = Math.floor((today - reservationDate) / 86400000);
    const key =
      days < 0
        ? "Upcoming"
        : days === 0
          ? "Today"
          : days === 1
            ? "Yesterday"
            : days < 7
              ? "This week"
              : "Earlier";
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(reservation);
  }

  return ["Upcoming", "Today", "Yesterday", "This week", "Earlier"]
    .filter((key) => buckets.has(key))
    .map((key) => ({ title: key, reservations: buckets.get(key) }));
});

function canLeaveFeedback(reservation) {
  return (
    props.showFeedback &&
    ["Completed", "Approved"].includes(reservation.status) &&
    reservationHasEnded(reservation)
  );
}

</script>

<template>
  <div v-if="groups.length" class="timeline">
    <section v-for="group in groups" :key="group.title" class="timeline-group">
      <h2>{{ group.title }}</h2>
      <div
        v-for="reservation in group.reservations"
        :key="reservation.id"
        class="timeline-item"
      >
        <ReservationCard
          :reservation="reservation"
          :admin="admin"
          :is-new="newReservationIds.includes(reservation.id)"
          @approve="emit('approve', $event)"
          @reject="emit('reject', $event)"
        />
        <FeedbackForm
          v-if="canLeaveFeedback(reservation)"
          :reservation="reservation"
        />
      </div>
    </section>
  </div>
  <div v-else class="empty-state">
    <strong>{{ emptyTitle }}</strong>
    {{ emptyText }}
  </div>
</template>
