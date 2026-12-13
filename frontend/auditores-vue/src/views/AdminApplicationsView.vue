<script setup>
import { computed, onMounted, ref } from "vue";
import { apiRequest } from "../services/api.js";

const applications = ref([]);
const isLoading = ref(true);
const errorMessage = ref("");
const successMessage = ref("");
const busyUserId = ref(null);

const pendingCount = computed(
  () => applications.value.filter((user) => user.account_status === "PENDING").length,
);
const approvedCount = computed(
  () => applications.value.filter((user) => user.account_status === "APPROVED").length,
);
const rejectedCount = computed(
  () => applications.value.filter((user) => user.account_status === "REJECTED").length,
);

function fullName(person) {
  return [person.first_name, person.last_name].filter(Boolean).join(" ");
}

function displayDate(value) {
  return value ? new Date(value).toLocaleString() : "—";
}

function statusClass(status) {
  return `status-${String(status || "PENDING").toLowerCase()}`;
}

async function fetchApplications() {
  const people = await apiRequest("/users");
  if (!Array.isArray(people))
    throw new Error("The server returned an invalid applications response.");
  return people.filter(
    (person) => String(person.role?.role_name || "").toLowerCase() !== "admin",
  );
}

async function loadApplications() {
  isLoading.value = true;
  errorMessage.value = "";
  try {
    applications.value = await fetchApplications();
  } catch (error) {
    errorMessage.value = `Could not load applications from MySQL: ${error.message}`;
  } finally {
    isLoading.value = false;
  }
}

async function updateAccount(person, accountStatus) {
  errorMessage.value = "";
  successMessage.value = "";
  busyUserId.value = person.user_id;
  try {
    await apiRequest(`/users/${encodeURIComponent(person.user_id)}`, {
      method: "PATCH",
      body: JSON.stringify({ account_status: accountStatus }),
    });
    successMessage.value =
      accountStatus === "APPROVED"
        ? "Account approved in MySQL."
        : "Account rejected in MySQL.";
    await loadApplications();
  } catch (error) {
    errorMessage.value = `Could not update account: ${error.message}`;
  } finally {
    busyUserId.value = null;
  }
}

onMounted(loadApplications);
</script>

<template>
  <section class="admin-applications-page">
    <header class="page-heading">
      <div>
        <p class="eyebrow">Administration</p>
        <h1>Account Applications</h1>
        <p class="page-description">
          Applications are loaded directly from the AuditoRes MySQL database.
        </p>
      </div>
    </header>

    <div class="toolbar" style="gap: 10px">
      <RouterLink
        class="secondary-button application-nav-button"
        :to="{ name: 'admin-applications' }"
      >
        Account Applications
      </RouterLink>
      <RouterLink
        class="secondary-button application-nav-button"
        :to="{ name: 'admin-logs' }"
      >
        Activity Logs
      </RouterLink>
      <RouterLink
        class="secondary-button application-nav-button"
        :to="{ name: 'admin-users' }"
      >
        Manage Users
      </RouterLink>
    </div>

    <p v-if="errorMessage" class="inline-error" role="alert">{{ errorMessage }}</p>
    <p v-if="successMessage" class="message" role="status">{{ successMessage }}</p>

    <div class="grid grid-4" aria-label="Application summary">
      <div class="stat-card">
        <span class="stat-label">Total applications</span>
        <strong class="stat-value">{{ applications.length }}</strong>
      </div>
      <div class="stat-card">
        <span class="stat-label">Pending</span>
        <strong class="stat-value">{{ pendingCount }}</strong>
      </div>
      <div class="stat-card">
        <span class="stat-label">Approved</span>
        <strong class="stat-value">{{ approvedCount }}</strong>
      </div>
      <div class="stat-card">
        <span class="stat-label">Rejected</span>
        <strong class="stat-value">{{ rejectedCount }}</strong>
      </div>
    </div>

    <section class="card section-stack">
      <div class="row-between">
        <div>
          <h2>Submitted applications</h2>
          <p class="muted">Approve accounts before applicants can sign in.</p>
        </div>
        <button
          class="secondary-button"
          type="button"
          :disabled="isLoading || busyUserId !== null"
          @click="loadApplications"
        >
          {{ isLoading ? "Refreshing…" : "Refresh" }}
        </button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Applicant</th>
              <th>Account</th>
              <th>Date applied</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="isLoading">
              <td colspan="5">Loading account applications…</td>
            </tr>
            <tr v-else-if="applications.length === 0">
              <td colspan="5">No account applications yet.</td>
            </tr>
            <tr v-for="person in applications" v-else :key="person.user_id">
              <td>
                <strong>{{ fullName(person) }}</strong><br />
                <span class="muted">{{ person.email }}</span>
              </td>
              <td>User</td>
              <td>{{ displayDate(person.created_at) }}</td>
              <td>
                <span class="status-badge" :class="statusClass(person.account_status)">
                  {{ person.account_status || "PENDING" }}
                </span>
              </td>
              <td>
                <template v-if="person.account_status === 'PENDING'">
                  <div class="application-actions">
                    <button
                      class="primary-button application-decision-button"
                      type="button"
                      :disabled="busyUserId !== null"
                      @click="updateAccount(person, 'APPROVED')"
                    >
                      {{ busyUserId === person.user_id ? "Saving…" : "Approve" }}
                    </button>
                    <button
                      class="danger-button application-decision-button"
                      type="button"
                      :disabled="busyUserId !== null"
                      @click="updateAccount(person, 'REJECTED')"
                    >
                      Reject
                    </button>
                  </div>
                </template>
                <template v-else>—</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </section>
</template>
