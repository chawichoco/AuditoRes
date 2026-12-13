<script setup>
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import PageHeading from "../components/PageHeading.vue";
import { useAppStore } from "../stores/app.js";

const appStore = useAppStore();
const search = ref("");
const actionFilter = ref("");
const actions = computed(() =>
  [...new Set(appStore.logs.map((log) => log.action).filter(Boolean))].sort(),
);
const filteredLogs = computed(() => {
  const query = search.value.trim().toLowerCase();
  return appStore.logs.filter((log) => {
    const matchesText =
      !query ||
      [log.actor, log.action, log.details]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    return matchesText && (!actionFilter.value || log.action === actionFilter.value);
  });
});

function displayDate(value) {
  return value ? new Date(value).toLocaleString() : "—";
}
</script>

<template>
  <PageHeading
    eyebrow="Administration"
    title="Logs"
    description="Searchable record of important account and reservation actions."
    role="Admin"
  />
  <p class="admin-back-row">
    <RouterLink class="admin-back-link" :to="{ name: 'admin-applications' }">
      ← Back
    </RouterLink>
  </p>
  <section class="card section-stack">
    <div>
      <h2>Activity history</h2>
      <div class="filter-grid">
        <label class="field">
          Search
          <input v-model="search" type="search" placeholder="Actor, action or details" />
        </label>
        <label class="field">
          Action
          <select v-model="actionFilter">
            <option value="">All actions</option>
            <option v-for="action in actions" :key="action" :value="action">
              {{ action }}
            </option>
          </select>
        </label>
      </div>
    </div>
    <div v-if="filteredLogs.length" class="list">
      <article v-for="log in filteredLogs" :key="log.id" class="list-row log-row">
        <div>
          <h3>{{ log.action }}</h3>
          <p>{{ log.details || "No additional details." }}</p>
          <p class="muted">By {{ log.actor || "System" }}</p>
        </div>
        <small class="muted">{{ displayDate(log.timestamp) }}</small>
      </article>
    </div>
    <div v-else class="empty-state">
      <strong>No activity found</strong>
      Adjust the filters to see matching log entries.
    </div>
  </section>
</template>
