<script setup>
defineProps({
  user: {
    type: Object,
    required: true,
  },
});
const emit = defineEmits(["select"]);
</script>

<template>
  <article class="card user-card">
    <div class="user-card-top">
      <div>
        <h3>{{ user.name }}</h3>
        <p class="muted">{{ user.email }}</p>
        <span
          class="status-badge"
          :class="`status-${String(user.accountStatus || 'Active').toLowerCase()}`"
        >
          {{ user.accountStatus || "Active" }}
        </span>
      </div>
      <button
        class="dots"
        type="button"
        :aria-label="`View details and actions for ${user.name}`"
        @click="emit('select', user.id)"
      >
        •••
      </button>
    </div>
    <p class="role-line">
      {{ user.role || "Staff" }}<span v-if="user.organization"> · {{ user.organization }}</span>
    </p>
  </article>
</template>
