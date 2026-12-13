<script setup>
import { computed, ref } from "vue";
import PageHeading from "../components/PageHeading.vue";
import { useAppStore } from "../stores/app.js";

const appStore = useAppStore();
const search = ref("");
const ratingFilter = ref("");
const sortOrder = ref("newest");

const allFeedback = computed(() => appStore.feedbacks);
const averageRating = computed(() => {
  if (!allFeedback.value.length) return "0.0";
  const total = allFeedback.value.reduce(
    (sum, feedback) => sum + Number(feedback.rating || 0),
    0,
  );
  return (total / allFeedback.value.length).toFixed(1);
});
const positiveCount = computed(
  () => allFeedback.value.filter((feedback) => Number(feedback.rating) >= 4).length,
);
const feedbackDetails = computed(() =>
  allFeedback.value.map((feedback) => {
    const reservation = appStore.reservations.find(
      (item) => item.id === feedback.reservationId,
    );
    const user = appStore.userById(feedback.userId);
    return { ...feedback, reservation, user };
  }),
);
const filteredFeedback = computed(() => {
  const query = search.value.trim().toLowerCase();
  const filtered = feedbackDetails.value.filter((feedback) => {
    const matchesText =
      !query ||
      [
        feedback.comment,
        feedback.user?.name,
        feedback.user?.email,
        feedback.reservation?.eventName,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    return (
      matchesText &&
      (!ratingFilter.value ||
        Number(feedback.rating) === Number(ratingFilter.value))
    );
  });
  const orderByDate = (a, b) =>
    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  return filtered.sort((a, b) => {
    if (sortOrder.value === "oldest") return orderByDate(a, b);
    if (sortOrder.value === "highest")
      return Number(b.rating) - Number(a.rating) || -orderByDate(a, b);
    if (sortOrder.value === "lowest")
      return Number(a.rating) - Number(b.rating) || -orderByDate(a, b);
    return -orderByDate(a, b);
  });
});

function displayDate(value) {
  return value ? new Date(value).toLocaleString() : "—";
}
</script>

<template>
  <PageHeading
    eyebrow="Administration"
    title="User Feedback"
    description="Review auditorium experiences, monitor satisfaction and identify areas for improvement."
    role="Admin"
  />
  <div class="grid grid-3" aria-label="Feedback summary">
    <div class="stat-card">
      <span class="stat-label">Total feedback</span>
      <strong class="stat-value">{{ allFeedback.length }}</strong>
    </div>
    <div class="stat-card">
      <span class="stat-label">Average rating</span>
      <strong class="stat-value">{{ averageRating }} <span aria-hidden="true">★</span></strong>
    </div>
    <div class="stat-card">
      <span class="stat-label">Positive ratings</span>
      <strong class="stat-value">{{ positiveCount }}</strong>
      <span class="muted">4–5 star responses</span>
    </div>
  </div>
  <section class="card section-stack">
    <div>
      <h2>Feedback responses</h2>
      <div class="filter-grid">
        <label class="field">
          Search
          <input
            v-model="search"
            type="search"
            placeholder="Comment, event or user"
          />
        </label>
        <label class="field">
          Rating
          <select v-model="ratingFilter">
            <option value="">All ratings</option>
            <option v-for="rating in [5, 4, 3, 2, 1]" :key="rating" :value="String(rating)">
              {{ rating }} {{ rating === 1 ? "star" : "stars" }}
            </option>
          </select>
        </label>
        <label class="field">
          Sort by
          <select v-model="sortOrder">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="highest">Highest rating</option>
            <option value="lowest">Lowest rating</option>
          </select>
        </label>
      </div>
    </div>
    <div v-if="filteredFeedback.length" class="list">
      <article
        v-for="feedback in filteredFeedback"
        :key="feedback.id"
        class="feedback-admin-card"
      >
        <div class="feedback-admin-top">
          <div>
            <h3>{{ feedback.user?.name || "Unknown user" }}</h3>
            <p class="muted">
              {{ feedback.reservation?.eventName || "Reservation unavailable" }}
              <span v-if="feedback.user?.email"> · {{ feedback.user.email }}</span>
            </p>
          </div>
          <strong
            class="feedback-stars"
            :aria-label="`${feedback.rating} out of 5 stars`"
          >
            {{ "★".repeat(Number(feedback.rating) || 0) }}{{ "☆".repeat(5 - (Number(feedback.rating) || 0)) }}
            <span class="muted">{{ feedback.rating }}/5</span>
          </strong>
        </div>
        <p class="feedback-comment">{{ feedback.comment }}</p>
        <p class="muted feedback-date">Submitted {{ displayDate(feedback.createdAt) }}</p>
      </article>
    </div>
    <div v-else class="empty-state">
      <strong>No feedback found</strong>
      Adjust the filters or wait for users to submit feedback.
    </div>
  </section>
</template>
