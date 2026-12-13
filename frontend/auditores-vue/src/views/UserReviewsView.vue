<script setup>
import { computed } from "vue";
import PageHeading from "../components/PageHeading.vue";
import { useAppStore } from "../stores/app.js";
import { formatDate } from "../utils/reservations.js";

const appStore = useAppStore();
const userId = computed(() => appStore.currentUser?.id);
const reviews = computed(() =>
  appStore.feedbacks
    .filter((feedback) => feedback.userId === userId.value)
    .map((feedback) => ({
      ...feedback,
      reservation:
        appStore.reservations.find(
          (reservation) => reservation.id === feedback.reservationId,
        ) || {},
    }))
    .sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime(),
    ),
);
const averageRating = computed(() =>
  reviews.value.length
    ? (
        reviews.value.reduce(
          (sum, feedback) => sum + Number(feedback.rating || 0),
          0,
        ) / reviews.value.length
      ).toFixed(1)
    : "0.0",
);

function stars(value) {
  const rating = Math.max(0, Math.min(5, Number(value) || 0));
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}
</script>

<template>
  <PageHeading
    eyebrow="Your feedback"
    title="My reviews"
    description="View every review you have submitted for your past auditorium reservations."
  />
  <div class="grid grid-2" style="margin-bottom: 16px">
    <div class="stat-card">
      <span class="stat-label">Total reviews</span>
      <strong class="stat-value">{{ reviews.length }}</strong>
    </div>
    <div class="stat-card">
      <span class="stat-label">Your average rating</span>
      <strong class="stat-value">{{ averageRating }} / 5</strong>
    </div>
  </div>
  <section class="card">
    <h2>
      Review history
      <span class="count-pill">{{ reviews.length }}</span>
    </h2>
    <p class="muted card-note">Your reviews are shown from newest to oldest.</p>
    <div v-if="reviews.length" class="section-stack">
      <article
        v-for="feedback in reviews"
        :key="feedback.id"
        class="card feedback-admin-card"
      >
        <div class="feedback-admin-top">
          <div>
            <h3>{{ feedback.reservation.eventName || "Auditorium reservation" }}</h3>
            <p class="muted">
              Reservation date:
              {{
                feedback.reservation.date
                  ? formatDate(feedback.reservation.date)
                  : "Unavailable"
              }}
            </p>
          </div>
          <strong
            class="feedback-stars"
            :aria-label="`${feedback.rating} out of 5 stars`"
          >
            {{ stars(feedback.rating) }}
          </strong>
        </div>
        <p class="feedback-comment">
          {{ feedback.comment || "No written comment." }}
        </p>
        <p class="muted feedback-date">
          Reviewed on
          {{
            feedback.createdAt
              ? new Date(feedback.createdAt).toLocaleString()
              : "Date unavailable"
          }}
        </p>
      </article>
    </div>
    <div v-else class="empty-state">
      <strong>You have not submitted any reviews yet</strong>
      After your auditorium reservation has ended, open My reservations and
      submit feedback. Your submitted reviews will be saved here.
    </div>
  </section>
  <p style="margin-top: 16px">
    <RouterLink
      class="secondary-button"
      :to="{ name: 'user-reservations', hash: '#past-reservations' }"
    >
      Go to past reservations →
    </RouterLink>
  </p>
</template>
