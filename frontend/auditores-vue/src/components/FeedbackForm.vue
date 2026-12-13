<script setup>
import { computed, ref } from "vue";
import { useAppStore } from "../stores/app.js";

const props = defineProps({
  reservation: {
    type: Object,
    required: true,
  },
});
const appStore = useAppStore();
const rating = ref("");
const comment = ref("");
const errorMessage = ref("");
const savedFeedback = computed(() =>
  appStore.feedbacks.find(
    (item) => item.reservationId === props.reservation.id,
  ),
);

function submitFeedback() {
  errorMessage.value = "";
  const result = appStore.submitFeedback({
    reservationId: props.reservation.id,
    rating: rating.value,
    comment: comment.value,
  });
  if (!result.ok) {
    errorMessage.value = result.message;
    return;
  }
}
</script>

<template>
  <div
    v-if="savedFeedback"
    class="notice"
    style="margin-top: 10px"
  >
    <strong>Feedback submitted</strong>
    <p class="muted">
      Your rating: {{ savedFeedback.rating }}/5 · {{ savedFeedback.comment }}
    </p>
  </div>
  <form
    v-else
    class="feedback-form card"
    style="margin-top: 12px; padding: 16px"
    @submit.prevent="submitFeedback"
  >
    <h3>How was your auditorium experience?</h3>
    <p class="muted">
      Your reservation has ended. Share your feedback to help us improve the
      auditorium services.
    </p>
    <label class="field">
      Rating
      <select v-model="rating" required>
        <option value="">Select a rating</option>
        <option value="5">5 - Excellent</option>
        <option value="4">4 - Very good</option>
        <option value="3">3 - Good</option>
        <option value="2">2 - Fair</option>
        <option value="1">1 - Poor</option>
      </select>
    </label>
    <label class="field">
      Your feedback
      <textarea
        v-model="comment"
        rows="3"
        minlength="3"
        maxlength="2000"
        placeholder="Tell us about your experience..."
        required
      />
    </label>
    <p v-if="errorMessage" class="inline-error" aria-live="polite">
      {{ errorMessage }}
    </p>
    <button class="primary-button" type="submit">Send feedback</button>
  </form>
</template>
