<script setup>
import { computed, ref } from "vue";
import { CONFIG, useAppStore } from "../stores/app.js";
import { formatDate } from "../utils/reservations.js";

const props = defineProps({
  reservationId: {
    type: String,
    required: true,
  },
  decisionType: {
    type: String,
    required: true,
    validator: (value) => ["approve", "reject"].includes(value),
  },
});
const emit = defineEmits(["close", "completed"]);
const appStore = useAppStore();
const rejectionReason = ref("");
const errorMessage = ref("");

const reservation = computed(
  () =>
    appStore.reservations.find((item) => item.id === props.reservationId) || null,
);
const conflicts = computed(() => {
  const target = reservation.value;
  if (!target) return [];
  return appStore.reservations.filter(
    (item) =>
      item.id !== target.id &&
      item.date === target.date &&
      item.status === "Pending" &&
      target.startTime < item.endTime &&
      target.endTime > item.startTime,
  );
});
const isApproval = computed(() => props.decisionType === "approve");

function confirmDecision() {
  const target = reservation.value;
  if (!target) {
    errorMessage.value = "This reservation could not be found.";
    return;
  }
  if (target.status !== "Pending") {
    errorMessage.value = "This reservation is no longer pending review.";
    return;
  }

  if (isApproval.value) {
    try {
      for (const conflict of conflicts.value) conflict.conflicting = true;
      target.status = "Approved";
      target.approvedAt = new Date().toISOString();
      appStore.log(
        appStore.currentUser?.name,
        "Reservation approved",
        `${target.eventName}${conflicts.value.length ? " · Conflict noted" : ""}`,
      );
      emit("completed", "Reservation approved.");
    } catch (error) {
      errorMessage.value = `Could not save the approval: ${error.message}`;
    }
    return;
  }

  const reason = rejectionReason.value.trim();
  if (reason.length < CONFIG.REJECTION_REASON_MIN_LENGTH) {
    errorMessage.value = `Please enter at least ${CONFIG.REJECTION_REASON_MIN_LENGTH} characters.`;
    return;
  }
  try {
    target.status = "Rejected";
    target.rejectionReason = reason;
    target.rejectedAt = new Date().toISOString();
    appStore.log(
      appStore.currentUser?.name,
      "Reservation rejected",
      `${target.eventName} · ${reason}`,
    );
    emit("completed", "Reservation rejected.");
  } catch (error) {
    errorMessage.value = `Could not save the rejection: ${error.message}`;
  }
}
</script>

<template>
  <div class="modal-backdrop" role="presentation" @click.self="emit('close')">
    <section
      class="modal-card"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="`reservation-${decisionType}-title`"
    >
      <template v-if="isApproval">
        <h2 :id="`reservation-${decisionType}-title`">Approve reservation?</h2>
        <p v-if="reservation">
          Approve <strong>{{ reservation.eventName }}</strong> for
          {{ formatDate(reservation.date) }}?
        </p>
        <p v-else class="inline-error">This reservation could not be found.</p>
        <p v-if="conflicts.length" class="inline-error">
          This overlaps {{ conflicts.length }} pending request(s). The other
          request(s) will be marked as conflicting.
        </p>
        <p v-if="errorMessage" class="inline-error" role="alert">
          {{ errorMessage }}
        </p>
        <div class="modal-actions">
          <button class="secondary-button" type="button" @click="emit('close')">
            Cancel
          </button>
          <button
            class="primary-button"
            type="button"
            :disabled="!reservation"
            @click="confirmDecision"
          >
            Confirm approval
          </button>
        </div>
      </template>
      <template v-else>
        <h2 :id="`reservation-${decisionType}-title`">Reject reservation</h2>
        <p v-if="reservation">
          {{ reservation.eventName }} · {{ formatDate(reservation.date) }}
        </p>
        <p v-else class="inline-error">This reservation could not be found.</p>
        <form class="form-stack" @submit.prevent="confirmDecision">
          <label class="field">
            Reason (at least {{ CONFIG.REJECTION_REASON_MIN_LENGTH }} characters)
            <textarea v-model="rejectionReason" required />
          </label>
          <p v-if="errorMessage" class="inline-error" role="alert">
            {{ errorMessage }}
          </p>
          <div class="modal-actions">
            <button class="secondary-button" type="button" @click="emit('close')">
              Cancel
            </button>
            <button class="danger-button" type="submit" :disabled="!reservation">
              Reject reservation
            </button>
          </div>
        </form>
      </template>
    </section>
  </div>
</template>
