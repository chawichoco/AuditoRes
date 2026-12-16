(function () {
  "use strict";
  const D = window.AuditoData;
  const CONFIG = D.CONFIG;
  const API_BASE = "https://auditores-production.up.railway.app/api";
  const API_TOKEN_KEY = "auditores.api-token";
  async function apiRequest(path, options) {
    const token = localStorage.getItem(API_TOKEN_KEY);
    const response = await fetch(API_BASE + path, {
      ...(options || {}),
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...((options && options.headers) || {}),
      },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || "The server request failed.");
    return payload;
  }
  function storeApiSession(result) {
    localStorage.setItem(API_TOKEN_KEY, result.access_token);
    const apiUser = result.user;
    const id = "api-" + apiUser.user_id;
    const roleName = apiUser.role && apiUser.role.role_name;
    const localUser = {
      id, name: [apiUser.first_name, apiUser.last_name].filter(Boolean).join(" "),
      email: apiUser.email, role: roleName === "admin" ? "Admin" : "User",
      isAdmin: roleName === "admin", accountStatus: "Active", password: "",
      createdAt: apiUser.created_at || new Date().toISOString()
    };
    const old = D.state.users.findIndex(x => x.id === id);
    if (old >= 0) D.state.users[old] = localUser; else D.state.users.push(localUser);
    D.state.session = { userId: id };
    D.persist();
    return localUser;
  }

  // Convert API reservation records into the view model used by the existing UI.
  // The API/database remains the source of truth; this is only an in-memory adapter.
  
  function normalizeApiTime(value) {
    const match = String(value || "").match(/(\d{2}):(\d{2})/);
    return match ? match[1] + ":" + match[2] : "";
  }



  function formatReservationTime(timeValue) {
    if (!timeValue) return "—";

    const [hours, minutes] = String(timeValue)
      .split(":")
      .map(Number);

    if (
      !Number.isInteger(hours) ||
      !Number.isInteger(minutes) ||
      hours < 0 || hours > 23 ||
      minutes < 0 || minutes > 59
    ) {
      return "—";
    }

    const date = new Date(2000, 0, 1, hours, minutes);

    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    });
  }


  function normalizeApiStatus(value) {
    const status = String(value || "").toUpperCase();
    const known = {
      PENDING: "Pending",
      APPROVED: "Approved",
      REJECTED: "Rejected",
      CANCELLED: "Cancelled",
      CANCELED: "Cancelled",
      COMPLETED: "Completed"
    };
    return known[status] || (status ? status.charAt(0) + status.slice(1).toLowerCase() : "Pending");
  }

  function upsertApiReservationUser(person) {
    if (!person || person.user_id == null) return null;
    const id = "api-" + person.user_id;
    const existing = D.state.users.find(item => item.id === id);
    const roleName = person.role && person.role.role_name
      ? person.role.role_name
      : (typeof person.role === "string" ? person.role : "");
    const normalizedRole = String(roleName || "").toLowerCase();
    const displayRole = normalizedRole === "admin"
      ? "Admin"
      : (["staff", "instructor", "organization"].includes(normalizedRole)
          ? normalizedRole.charAt(0).toUpperCase() + normalizedRole.slice(1)
          : ((existing && existing.role && existing.role !== "User") ? existing.role : "Staff"));
    const banUntil = person.booking_ban_until || (existing && existing.banUntil) || null;
    const isCurrentlyBanned = Boolean(banUntil && new Date(banUntil).getTime() > Date.now());
    const apiAccountStatus = String(person.account_status || "").toUpperCase();
    const localUser = {
      ...(existing || {}),
      id,
      name: [person.first_name, person.last_name].filter(Boolean).join(" ") || (existing && existing.name) || "AuditoRes user",
      email: person.email || (existing && existing.email) || "",
      role: displayRole,
      isAdmin: normalizedRole === "admin",
      accountStatus: isCurrentlyBanned ? "Banned" : (apiAccountStatus === "APPROVED" ? "Active" : apiAccountStatus === "REJECTED" ? "Rejected" : apiAccountStatus === "PENDING" ? "Pending" : ((existing && existing.accountStatus) || "Active")),
      cancellationWarnings: Number(person.cancellation_warnings ?? (existing && existing.cancellationWarnings) ?? 0),
      banUntil,
      createdAt: person.created_at || (existing && existing.createdAt) || new Date().toISOString()
    };
    if (existing) Object.assign(existing, localUser);
    else D.state.users.push(localUser);
    return localUser;
  }

  function normalizeApiReservation(row) {
    const owner = upsertApiReservationUser(row.user);
    const rawDate = row.reservation_date || row.date || "";
    return {
      id: String(row.reservation_id != null ? row.reservation_id : row.id),
      userId: owner ? owner.id : "api-" + (row.user_id != null ? row.user_id : ""),
      eventName: row.event_name || row.eventName || "",
      date: String(rawDate).slice(0, 10),
      startTime: normalizeApiTime(row.start_time || row.startTime),
      endTime: normalizeApiTime(row.end_time || row.endTime),
      purpose: row.reason || row.purpose || "",
      status: normalizeApiStatus(row.status),
      submittedAt: row.created_at || row.submitted_at || row.submittedAt || new Date().toISOString(),
      rejectionReason: row.rejection_reason || row.rejectionReason || "",
      cancellationReason: row.cancellation_reason || row.cancellationReason || "",
      cancelledAt: row.cancelled_at || row.cancelledAt || null,
      role: row.requester_role || row.role || "",
      organization: row.organization || "",
      newForAdmin: false
    };
  }

  async function loadReservationsFromApi() {
    const endpoint = isAdminPage ? "/reservations" : "/reservations/mine";
    const rows = await apiRequest(endpoint);
    if (!Array.isArray(rows)) {
      throw new Error("The reservations endpoint returned an unexpected response.");
    }
    D.state.reservations = rows.map(normalizeApiReservation);
    return D.state.reservations;
  }

  function monthBounds(date) {
    const first = new Date(date.getFullYear(), date.getMonth(), 1);
    const last = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    return { from: isoDay(first), to: isoDay(last) };
  }

  async function loadAvailabilityForMonth(date) {
    const range = monthBounds(date);
    const query = "?from=" + encodeURIComponent(range.from) + "&to=" + encodeURIComponent(range.to);
    const result = await apiRequest("/availability/occupied" + query);
    apiOccupiedReservations = Array.isArray(result.reservations) ? result.reservations.map((item) => ({
      date: String(item.date || item.reservation_date || "").slice(0, 10),
      startTime: normalizeApiTime(item.start_time),
      endTime: normalizeApiTime(item.end_time),
      status: normalizeApiStatus(item.status),
      eventName: item.event_name || "Reservation",
      id: item.reservation_id
    })) : [];
    apiBlockedSchedules = Array.isArray(result.blocks) ? result.blocks.map((item) => ({
      date: String(item.date || "").slice(0, 10),
      startTime: normalizeApiTime(item.start_time),
      endTime: normalizeApiTime(item.end_time),
      purpose: item.purpose || "Blocked by administrator"
    })) : [];
    availabilityLoadError = "";
    return result;
  }

  async function loadCurrentUserFromApi() {
    try {
      apiCurrentUser = await apiRequest("/auth/me");
      if (user) {
        user.cancellationWarnings = Number(apiCurrentUser.cancellation_warnings || 0);
        user.banUntil = apiCurrentUser.booking_ban_until || null;
        if (user.banUntil && new Date(user.banUntil).getTime() > Date.now()) user.accountStatus = "Banned";
      }
      return apiCurrentUser;
    } catch (error) {
      console.warn("Could not load current account restrictions.", error);
      return null;
    }
  }

  async function loadAdminUsersFromApi() {
    const people = await apiRequest("/users");
    if (!Array.isArray(people)) throw new Error("The users endpoint returned an unexpected response.");
    const mapped = people.map(upsertApiReservationUser);
    D.state.users = D.state.users.filter((item) => item.isAdmin && !String(item.id).startsWith("api-"));
    D.state.users.push(...mapped);
    return mapped;
  }

  function timeToMinutes(value) {
    const match = String(value || "").match(/^(\d{1,2}):(\d{2})/);
    return match ? Number(match[1]) * 60 + Number(match[2]) : -1;
  }

  function intervalOverlaps(date, start, end) {
    if (D.state.blockedDates.some((item) => item.date === date)) return true;
    const startMinutes = timeToMinutes(start);
    const endMinutes = timeToMinutes(end);
    if (startMinutes < 0 || endMinutes <= startMinutes) return true;
    const reservationConflict = apiOccupiedReservations.some((item) =>
      item.date === date && startMinutes < timeToMinutes(item.endTime) && endMinutes > timeToMinutes(item.startTime)
    );
    const blockConflict = apiBlockedSchedules.some((item) =>
      item.date === date && startMinutes < timeToMinutes(item.endTime) && endMinutes > timeToMinutes(item.startTime)
    );
    return reservationConflict || blockConflict;
  }

  function dateIsFullyUnavailable(date) {
    if (D.state.blockedDates.some((item) => item.date === date)) return true;
    const ranges = [
      ...apiOccupiedReservations.filter((item) => item.date === date),
      ...apiBlockedSchedules.filter((item) => item.date === date),
    ].map((item) => [timeToMinutes(item.startTime), timeToMinutes(item.endTime)])
      .filter((range) => range[0] >= 0 && range[1] > range[0])
      .sort((a, b) => a[0] - b[0]);
    let coveredUntil = CONFIG.OPENING_HOUR * 60;
    const closing = CONFIG.CLOSING_HOUR * 60;
    for (const range of ranges) {
      if (range[1] <= coveredUntil) continue;
      if (range[0] > coveredUntil) return false;
      coveredUntil = Math.max(coveredUntil, range[1]);
      if (coveredUntil >= closing) return true;
    }
    return coveredUntil >= closing;
  }
  async function loadAdminApplications() {
    const host = $("#app-content");
    if (!host) return;
    try {
      const people = (await apiRequest("/users")).filter(x => x.role && x.role.role_name !== "admin");
      const pending = people.filter(x => x.account_status === "PENDING");
      const approved = people.filter(x => x.account_status === "APPROVED");
      const rejected = people.filter(x => x.account_status === "REJECTED");
      const rows = people.map(person => {
        const status = person.account_status || "PENDING";
        const fullName = [person.first_name, person.last_name].join(" ");
        const action = status === "PENDING"
          ? '<button class="primary-button" data-action="approve-account" data-id="' + person.user_id + '">Approve</button> <button class="danger-button" data-action="reject-account" data-id="' + person.user_id + '">Reject</button>'
          : "—";
        return '<tr><td><strong>' + esc(fullName) + '</strong><br><span class="muted">' + esc(person.email) + '</span></td><td>User</td><td>' + esc(person.created_at ? new Date(person.created_at).toLocaleString() : "—") + '</td><td>' + badge(status) + '</td><td>' + action + '</td></tr>';
      }).join("");
      host.innerHTML = pageHeader("Administration", "Account Applications", "Applications are loaded directly from the AuditoRes MySQL database.") +
        '<div class="toolbar" style="gap:10px"><a class="secondary-button" href="admin-applications.html">Account Applications</a><a class="secondary-button" href="admin-logs.html">Activity Logs</a><a class="secondary-button" href="admin-users.html">Manage Users</a></div>' +
        '<div class="grid grid-4"><div class="stat-card"><span class="stat-label">Total applications</span><strong class="stat-value">' + people.length + '</strong></div><div class="stat-card"><span class="stat-label">Pending</span><strong class="stat-value">' + pending.length + '</strong></div><div class="stat-card"><span class="stat-label">Approved</span><strong class="stat-value">' + approved.length + '</strong></div><div class="stat-card"><span class="stat-label">Rejected</span><strong class="stat-value">' + rejected.length + '</strong></div></div>' +
        '<section class="card section-stack"><div class="row-between"><div><h2>Submitted applications</h2><p class="muted">Approve accounts before applicants can sign in.</p></div><button class="secondary-button" data-action="refresh-applications">Refresh</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Applicant</th><th>Account</th><th>Date applied</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="5">No account applications yet.</td></tr>') + '</tbody></table></div></section>';
    } catch (error) {
      host.insertAdjacentHTML("afterbegin", '<p class="inline-error">Could not load applications from MySQL: ' + esc(error.message) + '</p>');
    }
  }
  const $ = (selector, root) => (root || document).querySelector(selector);
  const esc = (value) =>
    String(value == null ? "" : value).replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );
  const fmtDate = (value, options) =>
    value
      ? new Date(value + "T12:00:00").toLocaleDateString(
          undefined,
          options || { year: "numeric", month: "short", day: "numeric" },
        )
      : "";
  
  const fmtTime = (value) => {
    const match = String(value || "").match(/^(\d{1,2}):(\d{2})/);

    if (!match) return "—";

    const hours = Number(match[1]);
    const minutes = Number(match[2]);

    if (hours > 23 || minutes > 59) return "—";

    const date = new Date(2000, 0, 1, hours, minutes);

    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    });
  };

  const isoDay = (date) =>
    date.getFullYear() +
    "-" +
    String(date.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(date.getDate()).padStart(2, "0");
  const isQueueReservation = (reservation) => {
    if (reservation.status === "Pending") return reservation.date >= isoDay(new Date());
    if (reservation.status === "Approved")
      return reservation.date > isoDay(new Date()) ||
        (reservation.date === isoDay(new Date()) && !reservationHasEnded(reservation));
    return false;
  };
  const isHistoryReservation = (reservation) =>
    !isQueueReservation(reservation);
  const addDays = (date, amount) => {
    const result = new Date(date);
    result.setDate(result.getDate() + amount);
    return result;
  };
  const currentPage = document.body.dataset.page || "login";
  const adminPaths = {
    dashboard: "admin-dashboard.html",
    reservations: "admin-reservations.html",
    calendar: "admin-calendar.html",
    users: "admin-users.html",
    applications: "admin-applications.html",
    feedback: "admin-feedback.html",
    history: "admin-history.html",
    logs: "admin-logs.html",
    profile: "admin-profile.html",
  };
  const userPaths = {
    dashboard: "user-dashboard.html",
    calendar: "user-calendar.html",
    reserve: "user-reservation.html",
    reservations: "user-reservations.html",
    history: "user-history.html",
    reviews: "user-reviews.html",
    profile: "user-profile.html",
  };
  const isAdminPage = currentPage.indexOf("admin-") === 0;
  const pageKey = currentPage.replace(/^admin-/, "").replace(/^user-/, "");
  const user = D.currentUser;
  const newAdminIds = new Set();
  let apiCurrentUser = null;
  let apiOccupiedReservations = [];
  let apiBlockedSchedules = [];
  let availabilityLoadError = "";
  const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  function badge(status) {
    const css = String(status || "").toLowerCase();
    return (
      '<span class="status-badge status-' +
      esc(css) +
      '">' +
      esc(status) +
      "</span>"
    );
  }
  function roleText(person) {
    return (
      esc(person.role || "Staff") +
      (person.organization ? " · " + esc(person.organization) : "")
    );
  }
  function heading(eyebrow, title, description, role) {
    return (
      '<header class="page-heading"><div><p class="eyebrow">' +
      eyebrow +
      "</p><h1>" +
      title +
      "</h1>" +
      (description
        ? '<p class="page-description">' + description + "</p>"
        : "") +
      '</div><span class="role-badge"><span class="role-dot"></span>' +
      role +
      "</span></header>"
    );
  }
  function card(title, body, extra, id) {
    return (
      "<section " +
      (id ? 'id="' + id + '" ' : "") +
      'class="card ' +
      (extra || "") +
      '">' +
      (title ? "<h2>" + title + "</h2>" : "") +
      body +
      "</section>"
    );
  }
  function cancellationWarningsMarkup() {
    const warnings = [
      "You may cancel within " + CONFIG.CANCEL_WINDOW_MINUTES + " minutes after submitting your reservation.",
      "Every successful cancellation adds one warning to your account.",
      "When you receive two warnings, new reservation requests are blocked for five months.",
      "A cancellation reason is required and will be visible to the administrator.",
    ];
    return (
      '<ul class="warning-list">' +
      warnings
        .map((warning) =>
          "<li>" +
          esc(
            warning.replace(
              "{BAN_LENGTH_MONTHS}",
              CONFIG.BAN_LENGTH_MONTHS,
            ),
          ) +
          "</li>",
        )
        .join("") +
      "</ul>"
    );
  }
  function reservationCard(reservation, options) {
    options = options || {};
    const owner = D.userById(reservation.userId);
    const cancelable =
      reservation.status === "Pending" || reservation.status === "Approved";
    const submitted = new Date(reservation.submittedAt || Date.now()).getTime();
    const left =
      CONFIG.CANCEL_WINDOW_MINUTES * 60000 - (Date.now() - submitted);
    let cancelControl = "";
    if (options.admin && cancelable) {
      cancelControl = '<button class="danger-button" data-action="admin-cancel-reservation" data-id="' + esc(reservation.id) + '">Cancel request</button>';
    } else if (options.allowCancel && cancelable) {
      cancelControl =
        left > 0
          ? '<button class="danger-button" data-action="cancel-reservation" data-id="' +
            esc(reservation.id) +
            '">Cancel</button><small class="cancel-countdown" data-countdown="' +
            submitted +
            '"></small>'
          : '<button class="danger-button" disabled title="The cancellation window ended ' +
            CONFIG.CANCEL_WINDOW_MINUTES +
            ' minutes after submission.">Cancel</button><small class="cancel-countdown">Cancellation window ended</small>';
    }
    return (
      '<article class="list-row"><div><div class="new-mark" ' +
      ((reservation.newForAdmin || newAdminIds.has(reservation.id)) && options.admin ? "" : "hidden") +
      ">New request</div><h3>" +
      esc(reservation.eventName) +
      "</h3>" +
      "<p><strong>" +
      fmtDate(reservation.date) +
      "</strong> · " +
      fmtTime(reservation.startTime) +
      "–" +
      fmtTime(reservation.endTime) +
      "</p>" +
      (options.admin && owner
        ? "<p>Requested by " +
          esc(owner.name) +
          " · " +
          esc(owner.email) +
          "</p>"
        : "") +
      '<p class="role-line">' +
      (reservation.role
        ? esc(reservation.role) +
          (reservation.organization
            ? " · " + esc(reservation.organization)
            : "")
        : owner
          ? roleText(owner)
          : roleText(user || {})) +
      "</p>" +
      (reservation.purpose ? "<p>" + esc(reservation.purpose) + "</p>" : "") +
      (reservation.rejectionReason
        ? "<p><strong>Admin reason:</strong> " + esc(reservation.rejectionReason) + "</p>"
        : "") +
      (options.admin && reservation.cancellationReason
        ? "<p><strong>Cancellation reason:</strong> " + esc(reservation.cancellationReason) + "</p>"
        : "") +
      (reservation.conflicting
        ? '<p class="inline-error">This request conflicts with another approved reservation.</p>'
        : "") +
      '</div><div class="list-row-side">' +
      badge(reservation.status) +
      cancelControl +
      (options.admin && reservation.status === "Pending"
        ? '<div class="toolbar row-actions"><button class="primary-button" data-action="approve" data-id="' +
          esc(reservation.id) +
          '">Approve</button><button class="danger-button" data-action="reject" data-id="' +
          esc(reservation.id) +
          '">Reject</button></div>'
        : "") +
      "</div></article>"
    );
  }
  function reservationHasEnded(reservation) {
    const end = new Date(reservation.date + "T" + reservation.endTime + ":00");
    return end.getTime() <= Date.now();
  }
  function feedbackFormMarkup(reservation) {
    const existing = D.state.feedbacks.find((item) => item.reservationId === reservation.id);
    if (existing) return '<div class="notice" style="margin-top:10px"><strong>Feedback submitted</strong><p class="muted">Your rating: ' + esc(existing.rating) + '/5 · ' + esc(existing.comment) + '</p></div>';
    return '<form class="feedback-form card" data-reservation-id="' + esc(reservation.id) + '" style="margin-top:12px;padding:16px"><h3>How was your auditorium experience?</h3><p class="muted">Your reservation has ended. Share your feedback to help us improve the auditorium services.</p><label class="field">Rating<select name="rating" required><option value="">Select a rating</option><option value="5">5 - Excellent</option><option value="4">4 - Very good</option><option value="3">3 - Good</option><option value="2">2 - Fair</option><option value="1">1 - Poor</option></select></label><label class="field">Your feedback<textarea name="comment" rows="3" minlength="3" maxlength="2000" placeholder="Tell us about your experience..." required></textarea></label><p class="form-message" aria-live="polite"></p><button class="primary-button" type="submit">Send feedback</button></form>';
  }
  function timeline(items, showUser, emptyMarkup) {
    if (!items.length)
      return (
        emptyMarkup ||
        '<div class="empty-state"><strong>No past reservations yet</strong>Completed reservations and past or closed requests will appear here.</div>'
      );
    const buckets = new Map();
    items.forEach((item) => {
      const date = new Date(item.date + "T12:00:00");
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const days = Math.floor((today - date) / 86400000);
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
      buckets.get(key).push(item);
    });
    const order = ["Upcoming", "Today", "Yesterday", "This week", "Earlier"];
    return (
      '<div class="timeline">' +
      order
        .filter((key) => buckets.has(key))
        .map(
          (key) =>
            '<section class="timeline-group"><h2>' +
            key +
            "</h2>" +
            buckets
              .get(key)
              .map((item) => {
                const owner = D.userById(item.userId);
                return (
                  '<div class="timeline-item">' +
                  reservationCard(item, { admin: showUser }) +
                  (!showUser && ["Completed", "Approved"].includes(item.status) && reservationHasEnded(item)
                    ? feedbackFormMarkup(item)
                    : "") +
                  "</div>"
                );
              })
              .join("") +
            "</section>",
        )
        .join("") +
      "</div>"
    );
  }
  function mount(content) {
    const appContent = $("#app-content");
    if (!appContent) {
      throw new Error("The page is missing its #app-content element.");
    }
    appContent.innerHTML = content;
    const activePerson = D.currentUser;
    $("#nav-avatar").textContent = (activePerson.name || "?")
      .charAt(0)
      .toUpperCase();
    $("#nav-user-name").textContent = activePerson.name;
    document.querySelectorAll(".nav-link[data-nav-key]").forEach((link) => {
      const active = link.dataset.navKey === pageKey;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    updateCountdowns();
  }
  function toast(message) {
    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = message;
    document.body.appendChild(node);
    setTimeout(() => node.remove(), 3500);
  }
  function openModal(title, body, actions, closable) {
    document.querySelector(".modal-backdrop")?.remove();
    const wrapper = document.createElement("div");
    wrapper.className = "modal-backdrop";
    wrapper.innerHTML =
      '<section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
      (closable
        ? '<button type="button" class="modal-close" data-action="close-modal" aria-label="Close">✕</button>'
        : "") +
      '<h2 id="modal-title">' +
      title +
      "</h2><div>" +
      body +
      '</div><div class="modal-actions">' +
      actions +
      "</div></section>";
    wrapper.addEventListener("click", (event) => {
      if (event.target === wrapper) wrapper.remove();
    });
    document.body.appendChild(wrapper);
  }
  function closeModal() {
    document.querySelector(".modal-backdrop")?.remove();
  }
  function pageHeader(eyebrow, title, desc) {
    return heading(eyebrow, title, desc, isAdminPage ? "Admin" : "User");
  }
  function adminPage() {
    const reservations = D.state.reservations;
    if (pageKey === "dashboard") {
      const counts = ["Approved", "Cancelled", "Pending"].map((status) => [
        status,
        reservations.filter((r) => r.status === status).length,
      ]);
      // Reservations per month of the current year, counted from the stored
      // reservation records (by the date each request was submitted).
      const chartYear = new Date().getFullYear();
      const monthly = new Array(12).fill(0);
      reservations.forEach((r) => {
        const made = new Date(r.submittedAt || r.date + "T12:00:00");
        if (!isNaN(made) && made.getFullYear() === chartYear)
          monthly[made.getMonth()] += 1;
      });
      const monthlyMax = Math.max(1, ...monthly);
      const monthlyTotal = monthly.reduce((sum, n) => sum + n, 0);
      return (
        pageHeader(
          "Admin workspace",
          "Dashboard",
          "A clear view of current auditorium activity.",
        ) +
        '<div class="grid grid-3" aria-label="Reservation summary">' +
        counts
          .map(
            ([label, count]) =>
              '<div class="stat-card"><span class="stat-label">' +
              label +
              '</span><strong class="stat-value">' +
              count +
              "</strong></div>",
          )
          .join("") +
        "</div>" +
        card(
          "Reservations per month · " + chartYear,
          '<p class="muted card-note">' +
            monthlyTotal +
            (monthlyTotal === 1 ? " reservation" : " reservations") +
            " submitted this year.</p>" +
            '<div class="chart" role="img" aria-label="Bar chart of reservations submitted in each month of ' +
            chartYear +
            '">' +
            monthly
              .map(
                (value, index) =>
                  '<div class="chart-col"><div class="chart-bar-wrap" style="--h:' +
                  (value / monthlyMax) * 100 +
                  '%"><span class="chart-value' +
                  (value ? "" : " is-zero") +
                  '">' +
                  value +
                  '</span><div class="chart-bar' +
                  (value ? "" : " is-zero") +
                  '" title="' +
                  MONTH_NAMES[index] +
                  ": " +
                  value +
                  '"></div></div><small title="' +
                  MONTH_NAMES[index] +
                  '">' +
                  MONTH_NAMES[index].slice(0, 3) +
                  "</small></div>",
              )
              .join("") +
            "</div>",
          "chart-card",
        ) 
      );
    }
    if (pageKey === "reservations") {
      reservations.forEach((r) => {
        if (r.newForAdmin) newAdminIds.add(r.id);
      });
      const page =
        pageHeader(
          "Administration",
          "Reservations",
          "Review new requests, manage decisions and look back at past reservations.",
        ) +
        '<div class="toolbar"><input id="admin-reservation-search" placeholder="Search events, users or purpose" aria-label="Search reservations"><select id="admin-status" aria-label="Filter by status"><option value="All">All statuses</option><option>Pending</option><option>Approved</option><option>Rejected</option><option>Cancelled</option><option>Completed</option></select><select id="admin-user" aria-label="Filter by user"><option value="">All users</option>' +
        D.state.users
          .filter((x) => !x.isAdmin)
          .map(
            (x) =>
              '<option value="' + esc(x.id) + '">' + esc(x.name) + "</option>",
          )
          .join("") +
        '</select><input type="date" id="admin-date" aria-label="Filter by date"></div>' +
        '<div class="section-stack">' +
        card(
          'Current reservations <span class="count-pill" id="current-count">0</span>',
          '<p class="muted card-note">Pending requests and approved reservations from today onward.</p><div class="list" id="admin-reservation-list"></div>',
        ) +
        card(
          'Past reservations <span class="count-pill" id="past-count">0</span>',
          '<p class="muted card-note">Completed, rejected and cancelled requests, and anything dated before today.</p><div id="admin-history-list"></div>',
          "",
          "past-reservations",
        ) +
        "</div>";
      reservations.forEach((r) => {
        r.newForAdmin = false;
      });
      D.persist();
      return page;
    }
    if (pageKey === "calendar")
      return (
        pageHeader(
          "Availability",
          "Calendar",
          "Select a date to mark it available or blocked.",
        ) + card("", '<div id="admin-calendar"></div>')
      );
    if (pageKey === "applications") {
      const applicants = D.state.users.filter((person) => !person.isAdmin);
      const pending = applicants.filter((person) => person.accountStatus === "Pending");
      const approved = applicants.filter((person) => person.accountStatus === "Active");
      const rejected = applicants.filter((person) => person.accountStatus === "Rejected");
      const rows = applicants.slice().sort((a,b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      return pageHeader("Administration", "Account Applications", "Review and approve newly registered AuditoRes accounts.") +
        '<div class="toolbar" style="gap:10px"><a class="secondary-button" href="admin-applications.html">Account Applications</a><a class="secondary-button" href="admin-logs.html">Activity Logs</a><a class="secondary-button" href="admin-users.html">Manage Users</a></div>' +
        '<div class="grid grid-4" aria-label="Application summary">' +
        [['Total applications', applicants.length], ['Pending', pending.length], ['Approved', approved.length], ['Rejected', rejected.length]].map(([label,value]) => '<div class="stat-card"><span class="stat-label">'+label+'</span><strong class="stat-value">'+value+'</strong></div>').join('') +
        '</div><section class="card section-stack"><div class="row-between"><div><h2>Submitted applications</h2><p class="muted">Approve accounts before applicants can sign in.</p></div><button class="secondary-button" data-action="refresh-applications">Refresh</button></div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Applicant</th><th>Requested account</th><th>Date applied</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
        (rows.length ? rows.map(person => '<tr><td><strong>'+esc(person.name)+'</strong><br><span class="muted">'+esc(person.email)+'</span></td><td>'+esc(person.role || 'Staff')+(person.organization ? ' · '+esc(person.organization) : '')+'</td><td>'+esc(person.createdAt ? new Date(person.createdAt).toLocaleString() : '—')+'</td><td>'+badge(person.accountStatus)+'</td><td>'+(person.accountStatus === 'Pending' ? '<button class="primary-button" data-action="approve-account" data-id="'+esc(person.id)+'">Approve</button> <button class="danger-button" data-action="reject-account" data-id="'+esc(person.id)+'">Reject</button>' : '—')+'</td></tr>').join('') : '<tr><td colspan="5">No account applications yet.</td></tr>') +
        '</tbody></table></div></section>';
    }
    if (pageKey === "users") {
      const users = D.state.users.filter((item) => !item.isAdmin);
      const counts = {
        Total: users.length,
        Active: users.filter((x) => x.accountStatus === "Active").length,
        Warned: users.filter((x) => x.accountStatus === "Warned").length,
        Banned: users.filter((x) => x.accountStatus === "Banned").length,
      };
      return (
        pageHeader(
          "Administration",
          "Users",
          "Search accounts and review reservation histories.",
        ) +
        '<div class="grid grid-4">' +
        Object.entries(counts)
          .map(
            ([label, value]) =>
              '<div class="stat-card"><span class="stat-label">' +
              label +
              '</span><strong class="stat-value">' +
              value +
              "</strong></div>",
          )
          .join("") +
        "</div>" +
        '<div class="toolbar"><input id="user-search" placeholder="Search name, email or organization" aria-label="Search accounts"></div><div class="grid grid-2" id="user-list">' +
        users.map((person) => userCard(person)).join("") +
        "</div>"
      );
    }
    if (pageKey === "feedback") {
      const feedbacks = D.state.feedbacks || [];
      const average = feedbacks.length
        ? (feedbacks.reduce((sum, item) => sum + Number(item.rating || 0), 0) / feedbacks.length).toFixed(1)
        : "0.0";
      const positive = feedbacks.filter((item) => Number(item.rating) >= 4).length;
      return (
        pageHeader(
          "Administration",
          "User Feedback",
          "Review auditorium experiences, monitor satisfaction and identify areas for improvement.",
        ) +
        '<div class="grid grid-3" aria-label="Feedback summary">' +
        '<div class="stat-card"><span class="stat-label">Total feedback</span><strong class="stat-value">' + feedbacks.length + '</strong></div>' +
        '<div class="stat-card"><span class="stat-label">Average rating</span><strong class="stat-value">' + average + ' <span aria-hidden="true">★</span></strong></div>' +
        '<div class="stat-card"><span class="stat-label">Positive ratings</span><strong class="stat-value">' + positive + '</strong><span class="muted">4–5 star responses</span></div>' +
        '</div>' +
        '<div class="toolbar"><input id="feedback-search" type="search" placeholder="Search user, event or comment" aria-label="Search feedback"><select id="feedback-rating" aria-label="Filter by rating"><option value="">All ratings</option><option value="5">5 stars</option><option value="4">4 stars</option><option value="3">3 stars</option><option value="2">2 stars</option><option value="1">1 star</option></select><select id="feedback-sort" aria-label="Sort feedback"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="highest">Highest rating</option><option value="lowest">Lowest rating</option></select></div>' +
        '<div id="feedback-list" class="section-stack"></div>'
      );
    }
    if (pageKey === "logs")
      return (
        pageHeader(
          "Administration",
          "Logs",
          "Searchable record of important account and reservation actions.",
        ) +
        '<div class="toolbar"><input id="log-search" placeholder="Search actor, action or details"><select id="log-action"><option value="">All actions</option>' +
        Array.from(new Set(D.state.logs.map((x) => x.action)))
          .map((action) => "<option>" + esc(action) + "</option>")
          .join("") +
        '</select></div><div id="log-list" class="list"></div>'
      );
    if (pageKey === "profile") return profilePage(true);
    return pageHeader("Admin", "Dashboard", "");
  }
  function userCard(person) {
    return (
      '<article class="card user-card"><div class="user-card-top"><div><h3>' +
      esc(person.name) +
      '</h3><p class="muted">' +
      esc(person.email) +
      '</p><p class="role-line">' +
      roleText(person) +
      "</p>" +
      badge(person.accountStatus) +
      '<p class="role-line">Cancellation warnings: <strong>' + Number(person.cancellationWarnings || 0) + ' / 2</strong></p>' +
      (person.banUntil && new Date(person.banUntil).getTime() > Date.now() ? '<p class="inline-error">Booking ban until ' + esc(fmtDate(String(person.banUntil).slice(0, 10))) + '</p>' : '') +
      '</div><button class="dots" data-action="user-menu" data-id="' +
      esc(person.id) +
      '" aria-label="Account actions">•••</button></div></article>'
    );
  }
  function userPage() {
    const mine = D.state.reservations.filter((r) => r.userId === user.id);
    if (pageKey === "dashboard") {
      const next = mine
        .filter((r) => r.status === "Approved")
        .sort((a, b) => a.date.localeCompare(b.date))[0];
      const historical = mine
        .filter(isHistoryReservation)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 3);
      const held = mine
        .filter((r) => ["Completed", "Approved"].includes(r.status))
        .reduce((sum, r) => sum + duration(r), 0);
      return (
        pageHeader(
          "Your space",
          "Welcome, " + esc(user.name.split(" ")[0]),
          "Manage auditorium requests and keep track of your events.",
        ) +
        '<div class="grid grid-3"><div class="stat-card"><span class="stat-label">Reservations</span><strong class="stat-value">' +
        mine.length +
        '</strong></div><div class="stat-card"><span class="stat-label">Hours booked</span><strong class="stat-value">' +
        held +
        '</strong></div><div class="stat-card"><span class="stat-label">Events held</span><strong class="stat-value">' +
        mine.filter((r) => r.status === "Completed").length +
        "</strong></div></div>" +
        '<div class="grid grid-2">' +
        card(
          "Current reservation",
          next
            ? reservationCard(next)
            : '<div class="empty-state"><strong>No upcoming reservation</strong>Ready to plan your next event?<br><a class="primary-button" style="margin-top:14px" href="' +
                userPaths.reserve +
                '">Reserve →</a></div>',
        ) +
        card(
          "Recent history",
          historical.length
            ? '<div class="list">' +
                historical.map((r) => reservationCard(r)).join("") +
                '</div><p style="margin:15px 0 0"><a href="' +
                userPaths.reservations +
                '#past-reservations">View all past reservations →</a></p>'
            : '<div class="empty-state">Your recent activity will appear here.</div>',
        ) +
        "</div>"
      );
    }
    if (pageKey === "calendar")
      return (
        pageHeader(
          "Availability",
          "Calendar",
          "Choose an open date to start planning your event.",
        ) +
        card(
          "",
          '<div id="user-calendar"></div><p class="muted" style="margin:14px 0 0">Fully occupied dates are gray and disabled. Partially booked dates remain selectable; unavailable times are gray in the time selectors.</p>',
        )
      );
    if (pageKey === "reserve") return reservePage();
    if (pageKey === "reservations")
      return (
        pageHeader(
          "Your activity",
          "My reservations",
          "Your current requests and past bookings, all in one place.",
        ) +
        '<div class="toolbar reservation-toolbar"><input id="reservation-search" placeholder="Search event name" aria-label="Search event name"><select id="reservation-filter" aria-label="Filter by status"><option value="All">All statuses</option><option>Pending</option><option>Approved</option><option>Rejected</option><option>Cancelled</option><option>Completed</option></select><label class="field date-filter-field">From<input id="from-date" type="date" aria-label="From date"></label><label class="field date-filter-field">Until<input id="to-date" type="date" aria-label="Until date"></label></div>' +
        '<div class="section-stack">' +
        card(
          'Current reservations <span class="count-pill" id="current-count">0</span>',
          '<p class="muted card-note">Pending requests and approved reservations from today onward.</p><div class="list" id="my-reservation-list"></div>',
        ) +
        card(
          'Past reservations <span class="count-pill" id="past-count">0</span>',
          '<p class="muted card-note">Completed, rejected and cancelled requests, and anything dated before today.</p><div id="user-history"></div>',
          "",
          "past-reservations",
        ) +
        "</div>"
      );
    if (pageKey === "reviews") return userReviewsPage();
    if (pageKey === "profile") return profilePage(false);
    return pageHeader("Your space", "Dashboard", "");
  }
  function userReviewsPage() {
    const mine = (D.state.feedbacks || [])
      .filter((item) => item.userId === user.id)
      .map((item) => ({
        ...item,
        reservation: D.state.reservations.find((r) => r.id === item.reservationId) || {},
      }))
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    const average = mine.length
      ? (mine.reduce((sum, item) => sum + Number(item.rating || 0), 0) / mine.length).toFixed(1)
      : "0.0";
    const cards = mine.length ? mine.map((item) => {
      const rating = Math.max(0, Math.min(5, Number(item.rating) || 0));
      const stars = "★".repeat(rating) + "☆".repeat(5 - rating);
      const reservation = item.reservation;
      return '<article class="card feedback-admin-card"><div class="feedback-admin-top"><div><h3>' + esc(reservation.eventName || "Auditorium reservation") + '</h3><p class="muted">Reservation date: ' + esc(reservation.date ? fmtDate(reservation.date) : "Unavailable") + '</p></div><strong class="feedback-stars" aria-label="' + rating + ' out of 5 stars">' + stars + '</strong></div><p class="feedback-comment">' + esc(item.comment || "No written comment.") + '</p><p class="muted feedback-date">Reviewed on ' + (item.createdAt ? new Date(item.createdAt).toLocaleString() : "Date unavailable") + '</p></article>';
    }).join("") : '<div class="empty-state"><strong>You have not submitted any reviews yet</strong>After your auditorium reservation has ended, open My reservations and submit feedback. Your submitted reviews will be saved here.</div>';
    return pageHeader("Your feedback", "My reviews", "View every review you have submitted for your past auditorium reservations.") +
      '<div class="grid grid-2" style="margin-bottom:16px"><div class="stat-card"><span class="stat-label">Total reviews</span><strong class="stat-value">' + mine.length + '</strong></div><div class="stat-card"><span class="stat-label">Your average rating</span><strong class="stat-value">' + average + ' / 5</strong></div></div>' +
      card('Review history <span class="count-pill">' + mine.length + '</span>', '<p class="muted card-note">Your reviews are shown from newest to oldest.</p><div class="section-stack">' + cards + '</div>') +
      '<p style="margin-top:16px"><a class="secondary-button" href="user-reservations.html#past-reservations">Go to past reservations →</a></p>';
  }
  function duration(r) {
    const [sh, sm] = r.startTime.split(":").map(Number),
      [eh, em] = r.endTime.split(":").map(Number);
    return Math.max(0, Math.round((eh * 60 + em - (sh * 60 + sm)) / 60));
  }
  function profilePage(admin) {
    const target = user;
    const mine = D.state.reservations.filter((r) => r.userId === target.id);
    const current = mine
      .filter((r) => r.status === "Approved" && isQueueReservation(r))
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    const recent = mine
      .filter(isHistoryReservation)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 3);
    return (
      pageHeader(
        admin ? "Account" : "Your account",
        admin ? "Admin profile" : "My profile",
        admin
          ? "Your account details."
          : "Your account details and reservation activity.",
      ) +
      '<section class="card"><div style="display:flex;align-items:center;gap:18px"><span class="profile-avatar avatar-small">' +
      esc(target.name.charAt(0)) +
      '</span><div><h2 style="margin:0">' +
      esc(target.name) +
      '</h2><p class="muted" style="margin:4px 0">' +
      esc(target.email) +
      '</p><p class="role-line">' +
      roleText(target) +
      " · Member since " +
      fmtDate((target.createdAt || "").slice(0, 10)) +
      "</p>" +
      badge(target.accountStatus) +
      (!admin ? '<p class="role-line">Cancellation warnings: <strong>' + Number(apiCurrentUser?.cancellation_warnings ?? target.cancellationWarnings ?? 0) + ' / 2</strong></p>' : '') +
      (target.restrictionReason
        ? '<p class="inline-error" style="margin-top:10px"><strong>Account restriction:</strong> ' +
          esc(target.restrictionReason) +
          (target.banUntil ? " · Ban ends " + fmtDate(String(target.banUntil).slice(0, 10)) : "") +
          "</p>"
        : (target.banUntil && new Date(target.banUntil).getTime() > Date.now() ? '<p class="inline-error" style="margin-top:10px"><strong>Booking restriction:</strong> You cannot submit new reservations until ' + esc(fmtDate(String(target.banUntil).slice(0, 10))) + '.</p>' : "")) +
      "</div></div></section>" +
      (!admin
        ? '<div class="grid grid-3" style="margin-top:16px"><div class="stat-card"><span class="stat-label">Reservations</span><strong class="stat-value">' +
          mine.length +
          '</strong></div><div class="stat-card"><span class="stat-label">Hours booked</span><strong class="stat-value">' +
          mine
            .filter((r) => ["Completed", "Approved"].includes(r.status))
            .reduce((sum, r) => sum + duration(r), 0) +
          '</strong></div><div class="stat-card"><span class="stat-label">Events held</span><strong class="stat-value">' +
          mine.filter((r) => r.status === "Completed").length +
          "</strong></div></div>"
        : "") +
      (admin
        ? ""
        : '<div class="grid grid-2">' +
          card(
            "Current reservation",
            current
              ? reservationCard(current)
              : '<div class="empty-state">No current reservation.</div>',
          ) +
          card(
            "Recent history",
            recent.length
              ? '<div class="list">' +
                  recent.map((r) => reservationCard(r)).join("") +
                  "</div>"
              : '<div class="empty-state">No recent reservation history.</div>',
          ) +
          "</div>") +
      card(
        "Change password",
        '<form id="change-password-form" class="form-stack"><label class="field">Current password<input type="password" name="current" required autocomplete="current-password"></label><label class="field">New password<input type="password" name="next" minlength="8" required autocomplete="new-password"></label><label class="field">Confirm new password<input type="password" name="confirm" required autocomplete="new-password"></label><p class="form-message"></p><button class="primary-button">Update password →</button></form>',
      )
    );
  }
  function reservePage() {
    const bookingBanUntil = apiCurrentUser?.booking_ban_until || null;
    const hasActiveBookingBan = Boolean(bookingBanUntil && new Date(bookingBanUntil).getTime() > Date.now());
    const requestedDate = new URLSearchParams(location.search).get("date");
    const selectedDate = requestedDate
      ? new Date(requestedDate + "T00:00:00")
      : null;
    const initialDate =
      selectedDate &&
      isoDay(selectedDate) === requestedDate &&
      /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
        ? requestedDate
        : "";

    const times = [];
    for (let hour = CONFIG.OPENING_HOUR; hour < CONFIG.CLOSING_HOUR; hour++)
      for (let minutes = 0; minutes < 60; minutes += 30)
        times.push(
          String(hour).padStart(2, "0") +
            ":" +
            String(minutes).padStart(2, "0"),
        );
    return (
      pageHeader(
        "Plan an event",
        "Request reservation",
        "Pick an available date and time for your event.",
      ) +
      (hasActiveBookingBan ? '<div class="notice" role="alert"><strong>Reservation booking is temporarily restricted.</strong><p>You cannot submit new reservation requests until ' + esc(fmtDate(String(bookingBanUntil).slice(0, 10))) + '.</p></div>' : '') +
      '<div class="grid grid-2"><div><section class="card"><h2>Reservation details</h2><p class="muted">Auditorium hours are 8:00 AM–10:00 PM. Minimum duration: ' +
      CONFIG.MIN_DURATION_HOURS +
      " hour(s).</p>" +
      (availabilityLoadError ? '<p class="inline-error" role="alert">Availability could not be refreshed: ' + esc(availabilityLoadError) + '. The server will still validate the slot when you submit.</p>' : '') +
      '<form id="reservation-form" class="form-stack"><label class="field">Event name<input name="eventName" required maxlength="100"></label>' +
      '<div class="field-row"><label class="field">Your role<select name="role" id="booking-role"><option>Staff</option><option>Instructor</option><option>Organization</option></select></label><label class="field org-field" hidden>Organization name<input name="organization" id="booking-org"></label></div>' +
      '<label class="field">Date<div class="selected-date-box"><div><span class="selected-date-label">Selected date</span><strong id="selected-date">' +
      (initialDate ? fmtDate(initialDate) : "Choose a date from Calendar") +
      '</strong></div><a class="secondary-button" href="user-calendar.html">' +
      (initialDate ? "Change date" : "Choose date") +
      '</a></div><input type="hidden" name="date" id="booking-date" value="' +
      esc(initialDate) +
      '" required></label>' +
      '<div class="field-row"><label class="field">Start time<select name="startTime" id="start-time" required><option value="">Choose start time</option>' +
      times
        .map((x) => '<option value="' + x + '">' + fmtTime(x) + "</option>")
        .join("") +
      '</select></label><label class="field">End time<select name="endTime" id="end-time" required><option value="">Choose end time</option>' +
      times
        .concat(["22:00"])
        .map((x) => '<option value="' + x + '">' + fmtTime(x) + "</option>")
        .join("") +
      "</select></label></div>" +
      '<label class="field">Purpose<textarea name="purpose" required minlength="10" maxlength="500"></textarea></label><p class="form-message"></p><button class="primary-button"' + (hasActiveBookingBan ? ' disabled title="Your five-month booking restriction is still active."' : '') + '>Send request →</button></form></section>' +
      '</div>' +
      '<aside class="notice warning-panel"><h2>Take note!</h2><p>Please review the cancellation warnings:</p>' +
      cancellationWarningsMarkup() +
      "</aside></div>"
    );
  }
  function userCalendarMarkup(monthOffset) {
    const base = new Date();
    base.setDate(1);
    base.setMonth(base.getMonth() + monthOffset);
    const year = base.getFullYear(),
      month = base.getMonth();
    const first = new Date(year, month, 1),
      totalDays = new Date(year, month + 1, 0).getDate();
    const blocked = D.state.blockedDates;
    const used = apiOccupiedReservations;
    const serverBlocks = apiBlockedSchedules;
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
      .map((x) => '<div class="calendar-weekday">' + x + "</div>")
      .join("");
    let cells = Array(first.getDay()).fill("<span></span>").join("");
    for (let n = 1; n <= totalDays; n++) {
      const date = isoDay(new Date(year, month, n));
      const isPast = date < isoDay(new Date());
      const block = blocked.find((x) => x.date === date);
      const dayReservations = used.filter((r) => r.date === date);
      const dayBlocks = serverBlocks.filter((r) => r.date === date);
      const fullyUnavailable = dateIsFullyUnavailable(date);
      const disabled = isPast || fullyUnavailable;
      const style = block || dayBlocks.length && fullyUnavailable
        ? "blocked"
        : dayReservations.length || dayBlocks.length
          ? "reserved"
          : "";
      const info = block || (dayBlocks.length && fullyUnavailable)
        ? "Blocked"
        : fullyUnavailable
          ? "Fully booked"
          : dayReservations.length || dayBlocks.length
            ? "Partially booked"
            : "Available";
      cells +=
        '<button type="button" class="calendar-day ' +
        style +
        '" data-action="' +
        "select-date" +
        '" data-date="' +
        date +
        '"' +
        (disabled ? " disabled" : "") +
        "><strong>" +
        n +
        "</strong><small>" +
        info +
        "</small></button>";
    }
    return (
      '<div class="calendar-head"><button class="secondary-button" data-action="' +
      "user-calendar-prev" +
      '" data-offset="' +
      (monthOffset - 1) +
      '">←</button><h2>' +
      base.toLocaleDateString(undefined, { month: "long", year: "numeric" }) +
      '</h2><button class="secondary-button" data-action="' +
      "user-calendar-next" +
      '" data-offset="' +
      (monthOffset + 1) +
      '">→</button></div><div class="calendar-grid">' +
      weekdays +
      cells +
      "</div>"
    );
  }
  let userCalendarOffset = 0;
  let adminCalendarOffset = 0;
  function adminCalendarMarkup() {
    const base = new Date();
    base.setDate(1);
    base.setMonth(base.getMonth() + adminCalendarOffset);
    const year = base.getFullYear(),
      month = base.getMonth(),
      first = new Date(year, month, 1),
      days = new Date(year, month + 1, 0).getDate();
    let cells = Array(first.getDay()).fill("<span></span>").join("");
    for (let n = 1; n <= days; n++) {
      const date = isoDay(new Date(year, month, n)),
        blocked = D.state.blockedDates.find((x) => x.date === date);
      const res = D.state.reservations.filter(
        (r) => r.date === date && ["Approved", "Pending"].includes(r.status),
      );
      cells +=
        '<button type="button" class="calendar-day ' +
        (blocked ? "blocked" : res.length ? "reserved" : "") +
        '" data-action="edit-date" data-date="' +
        date +
        '"><strong>' +
        n +
        "</strong><small>" +
        (blocked
          ? "Blocked"
          : res.length
            ? res.length + " request(s)"
            : "Available") +
        "</small></button>";
    }
    return (
      '<div class="calendar-head"><button class="secondary-button" data-action="admin-calendar-prev">←</button><h2>' +
      base.toLocaleDateString(undefined, { month: "long", year: "numeric" }) +
      '</h2><button class="secondary-button" data-action="admin-calendar-next">→</button></div><div class="calendar-grid">' +
      ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        .map((x) => '<div class="calendar-weekday">' + x + "</div>")
        .join("") +
      cells +
      "</div>"
    );
  }
  function loginPage() {
    const params = new URLSearchParams(location.search);
    const success = params.get("message");
    return `
      <main class="auth-shell login-shell">
        <aside class="auth-aside login-aside">
          <div class="auth-logo">
            <span class="brand-logo"><img src="CCISLOGO.png" alt="CCIS logo" /></span>
            <span>
              <strong class="brand-name">Audito<span>Res</span></strong>
              <small class="brand-caption">CCIS Auditorium Reservation System</small>
            </span>
          </div>
          <div>
            <p class="eyebrow">YOUR EVENT, YOUR SPACE</p>
            <h1>Make every moment memorable.</h1>
            <p>Reserve the CCIS Auditorium for your next gathering.</p>
          </div>
          <small class="muted">A simple way to bring your campus community together.</small>
        </aside>
        <section class="auth-content">
          <div class="auth-card">
            <p class="eyebrow">ACCOUNT ACCESS</p>
            <h2>Welcome to AuditoRes</h2>
            <p class="muted">Choose an account type, then sign in.</p>
            ${success ? '<p class="message">' + esc(success) + "</p>" : ""}
            <form id="login-form" class="form-stack" novalidate>
              <fieldset class="role-switch">
                <legend>Account type</legend>
                <label><input type="radio" name="accountType" value="user" checked /><span>User</span></label>
                <label><input type="radio" name="accountType" value="admin" /><span>Admin</span></label>
              </fieldset>
              <label class="field">Email address<input name="email" type="email" placeholder="you@gmail.com" autocomplete="email" required /></label>
              <label class="field">Password<span class="password-wrap"><input name="password" type="password" autocomplete="current-password" required /><button type="button" data-action="toggle-password">Show</button></span></label>
              <p class="form-message"></p>
              <button class="primary-button">Sign in →</button>
            </form>
            <div class="auth-links">
              <a href="register.html">Create account</a>
              <a href="forgot-password.html">Forgot password?</a>
            </div>
          </div>
        </section>
      </main>
    `;
  }
  
function registerPage() {
  return `
    <main class="auth-shell register-shell">
      <section class="auth-content">
        <div class="auth-card">
          <p class="eyebrow">NEW ACCOUNT</p>
          <h2>Create account</h2>

          <form id="register-form" class="form-stack" novalidate>
            <label class="field">
              Full name
              <input
                name="name"
                required
                minlength="2"
                autocomplete="name"
              />
            </label>

            <label class="field">
              Gmail address
              <input
                name="email"
                type="email"
                required
                placeholder="you@gmail.com"
                autocomplete="email"
              />
            </label>

            <div class="field-row">
              <label class="field">
                Password
                <span class="password-wrap">
                  <input
                    name="password"
                    type="password"
                    required
                    minlength="8"
                    autocomplete="new-password"
                  />
                  <button
                    type="button"
                    data-action="toggle-password"
                    data-label-hidden="Show"
                    data-label-visible="Hide"
                    data-aria-hidden="Show password"
                    data-aria-visible="Hide password"
                    aria-label="Show password"
                  >
                    Show
                  </button>
                </span>
              </label>

              <label class="field">
                Confirm password
                <span class="password-wrap">
                  <input
                    name="confirm"
                    type="password"
                    required
                    autocomplete="new-password"
                  />
                  <button
                    type="button"
                    data-action="toggle-password"
                    data-label-hidden="Show"
                    data-label-visible="Hide"
                    data-aria-hidden="Show confirmation password"
                    data-aria-visible="Hide confirmation password"
                    aria-label="Show confirmation password"
                  >
                    Show
                  </button>
                </span>
              </label>
            </div>

            <label class="terms-field">
              <input type="checkbox" name="terms" required />
              <span>
                I agree to the terms and reservation guidelines.
              </span>
            </label>

            <p class="form-message"></p>

            <button class="primary-button">
              Create account →
            </button>
          </form>

          <div class="auth-links">
            <a href="login.html">Back to login</a>
          </div>
        </div>
      </section>
    </main>
  `;
}

let otpResendTimer = null;

function updateOtpResendCountdown() {
  const button = document.getElementById(
    "resend-otp-button"
  );

  if (!button) return;

  const sentAt = Number(
    sessionStorage.getItem("auditores.resetSentAt") || 0
  );

  const remaining = Math.max(
    0,
    60000 - (Date.now() - sentAt)
  );

  if (remaining > 0) {
    const seconds = Math.ceil(remaining / 1000);

    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;

    button.disabled = true;

    button.textContent =
      "Resend code in " +
      String(minutes).padStart(2, "0") +
      ":" +
      String(remainder).padStart(2, "0");

  } else {
    button.disabled = false;
    button.textContent = "Resend OTP";
  }
}


function updateResetPasswordStrength(password) {
  const fill = document.getElementById(
    "reset-strength-fill"
  );

  const text = document.getElementById(
    "reset-strength-text"
  );

  if (!fill || !text) return;

  const checks = [
    password.length >= 8,
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9\s]/.test(password)
  ];

  const score = checks.filter(Boolean).length;

  const labels = [
    "Not entered",
    "Very weak",
    "Weak",
    "Medium",
    "Medium",
    "Strong"
  ];

  fill.style.width = (score * 20) + "%";

  fill.className = "password-strength-fill";

  if (score <= 2) {
    fill.classList.add("strength-weak");
  } else if (score <= 4) {
    fill.classList.add("strength-medium");
  } else {
    fill.classList.add("strength-strong");
  }

  text.textContent =
    "Password strength: " + labels[score];
}


document.addEventListener("input", function(event) {

  if (event.target.id === "reset-new-password") {
    updateResetPasswordStrength(event.target.value);
  }

});


document.addEventListener("click", function(event) {

  const button = event.target.closest(
    "[data-password-toggle]"
  );

  if (!button) return;

  const targetId = button.dataset.passwordToggle;

  const passwordInput = document.getElementById(
    targetId
  );

  if (!passwordInput) return;

  const isHidden = passwordInput.type === "password";

  passwordInput.type = isHidden ? "text" : "password";

  button.textContent = isHidden ? "Hide" : "Show";

  button.setAttribute(
    "aria-label",
    isHidden ? "Hide password" : "Show password"
  );

});


  
function forgotPage() {
  const stage = Number(
    sessionStorage.getItem("auditores.resetStage") || 1
  );

  const email =
    sessionStorage.getItem("auditores.resetEmail") || "";

  const message =
    sessionStorage.getItem("auditores.resetMessage") || "";

  // STAGE 1: Enter Gmail
  if (stage === 1) {
    return `
      <main class="auth-shell forgot-shell">
        <section class="auth-content">
          <div class="auth-card">
            <p class="eyebrow">RESET PASSWORD</p>
            <h2>Forgot password?</h2>

            <p class="muted">
              Enter the Gmail address registered
              to your AuditoRes account.
            </p>

            <form id="forgot-email-form" class="form-stack">
              <label class="field">
                Gmail address
                <input
                  type="email"
                  name="email"
                  placeholder="you@gmail.com"
                  required
                >
              </label>

              <p class="form-message"></p>

              <button type="submit" class="primary-button">
                Send OTP →
              </button>
            </form>

            <div class="auth-links">
              <a href="login.html">Back to login</a>
            </div>
          </div>
        </section>
      </main>
    `;
  }

  
// STAGE 2: Enter OTP
if (stage === 2) {
  return `
    <main class="auth-shell forgot-shell">
      <section class="auth-content">
        <div class="auth-card">
          <p class="eyebrow">EMAIL VERIFICATION</p>
          <h2>Check your Gmail.</h2>

          <p class="muted">
            We sent a six-digit verification code
            to <strong>${esc(email)}</strong>.
          </p>

          <form id="reset-code-form" class="form-stack">
            <label class="field">
              Enter OTP code
              <input
                name="otp"
                type="text"
                inputmode="numeric"
                maxlength="6"
                pattern="[0-9]{6}"
                placeholder="000000"
                autocomplete="one-time-code"
                required
              >
            </label>

            <p class="form-message" aria-live="polite"></p>

            <button class="primary-button">
              Verify OTP →
            </button>
          </form>

          <!-- RESEND OTP -->
          <form id="resend-otp-form" class="form-stack">
            <p class="muted">
              Didn't receive your code?
            </p>

            <p class="form-message" aria-live="polite"></p>

            <button
              type="submit"
              id="resend-otp-button"
              class="secondary-button"
              disabled
            >
              Resend code in 01:00
            </button>
          </form>

          <div class="auth-links">
            <a href="login.html">Back to login</a>
          </div>
        </div>
      </section>
    </main>
  `;
}


  
// STAGE 3: Create new password
if (stage === 3) {
  return `
    <main class="auth-shell forgot-shell">
      <section class="auth-content">
        <div class="auth-card">
          <p class="eyebrow">NEW PASSWORD</p>
          <h2>Create new password.</h2>

          <p class="muted">
            Create a strong password to protect your AuditoRes account.
          </p>

          <form id="reset-password-form" class="form-stack">

            <label class="field">
              New password

              <span class="password-wrap">
                <input
                  id="reset-new-password"
                  name="password"
                  type="password"
                  minlength="8"
                  autocomplete="new-password"
                  placeholder="Enter new password"
                  required
                >

                <button
                  type="button"
                  data-password-toggle="reset-new-password"
                >
                  Show
                </button>
              </span>
            </label>

            <!-- PASSWORD STRENGTH -->
            <div class="password-strength">
              <div class="password-strength-track">
                <div
                  id="reset-strength-fill"
                  class="password-strength-fill"
                ></div>
              </div>

              <p
                id="reset-strength-text"
                class="muted"
                aria-live="polite"
              >
                Password strength: Not entered
              </p>

              <small class="muted">
                Use at least 8 characters, uppercase and lowercase
                letters, a number, and a special character.
              </small>
            </div>

            <label class="field">
              Confirm new password

              <span class="password-wrap">
                <input
                  id="reset-confirm-password"
                  name="confirm"
                  type="password"
                  minlength="8"
                  autocomplete="new-password"
                  placeholder="Confirm new password"
                  required
                >

                <button
                  type="button"
                  data-password-toggle="reset-confirm-password"
                >
                  Show
                </button>
              </span>
            </label>

            <p class="form-message"></p>

            <button class="primary-button">
              Reset password →
            </button>

          </form>
        </div>
      </section>
    </main>
  `;
}


  // STAGE 4: Success
  return `
    <main class="auth-shell forgot-shell">
      <section class="auth-content">
        <div class="auth-card">
          <p class="eyebrow">PASSWORD UPDATED</p>
          <h2>Success!</h2>

          <p class="message">
            ${esc(message || "Your password has been reset successfully.")}
          </p>

          <a class="primary-button" href="login.html">
            Back to login →
          </a>
        </div>
      </section>
    </main>
  `;
}

  function updateCountdowns() {
    document.querySelectorAll("[data-countdown]").forEach((node) => {
      const remaining =
        CONFIG.CANCEL_WINDOW_MINUTES * 60000 -
        (Date.now() - Number(node.dataset.countdown));
      if (remaining <= 0) {
        node.textContent = "Cancellation window ended";
        node.previousElementSibling.disabled = true;
        node.previousElementSibling.title =
          "The cancellation window ended " +
          CONFIG.CANCEL_WINDOW_MINUTES +
          " minutes after submission.";
        return;
      }
      const minutes = Math.floor(remaining / 60000),
        seconds = Math.floor(remaining / 1000) % 60;
      node.textContent =
        "Time left to cancel: " +
        minutes +
        ":" +
        String(seconds).padStart(2, "0");
    });
  }
  async function setup() {
    if (
      currentPage === "login" &&
      sessionStorage.getItem("auditores.resetStage") === "4"
    ) {
      sessionStorage.removeItem("auditores.resetStage");
      sessionStorage.removeItem("auditores.resetEmail");
      sessionStorage.removeItem("auditores.resetMessage");
    }
    if (!["login", "register", "forgot"].includes(currentPage)) {
      if (
        !user ||
        (isAdminPage && !user.isAdmin) ||
        (!isAdminPage && user.isAdmin)
      ) {
        location.replace("login.html");
        return;
      }

      // Fetch shared reservation data before rendering any authenticated page.
      // Do not silently show this browser's old demo/localStorage reservations.
      let reservationLoadError = "";
      try {
        await loadReservationsFromApi();
      } catch (error) {
        console.error("Could not load reservations from the API.", error);
        D.state.reservations = [];
        reservationLoadError = error.message || "Unable to load reservations.";
      }

      await loadCurrentUserFromApi();

      if (!isAdminPage && ["calendar", "reserve"].includes(pageKey)) {
        const requested = pageKey === "reserve"
          ? new URLSearchParams(location.search).get("date")
          : null;
        const referenceDate = requested && /^\d{4}-\d{2}-\d{2}$/.test(requested)
          ? new Date(requested + "T12:00:00")
          : new Date();
        try {
          await loadAvailabilityForMonth(referenceDate);
        } catch (error) {
          availabilityLoadError = error.message || "Unable to load occupied time slots.";
          console.error("Could not load shared availability.", error);
        }
      }

      if (isAdminPage && pageKey === "users") {
        try {
          await loadAdminUsersFromApi();
        } catch (error) {
          console.error("Could not load admin user restrictions.", error);
        }
      }

      mount(isAdminPage ? adminPage() : userPage());

      if (reservationLoadError) {
        $("#app-content").insertAdjacentHTML(
          "afterbegin",
          '<p class="inline-error" role="alert">Could not load reservations from the server: ' +
            esc(reservationLoadError) +
            '. Please refresh or sign in again.</p>'
        );
      }

      if (currentPage === "admin-applications") loadAdminApplications();
    } else {
      document.body.replaceChildren();
      const container = document.createElement("div");
      container.innerHTML =
        currentPage === "login"
          ? loginPage()
          : currentPage === "register"
            ? registerPage()
            : forgotPage();
      document.body.append(...container.childNodes);
    }
    bind();

    // Start OTP resend countdown
    if (otpResendTimer) {
      clearInterval(otpResendTimer);
    }

    const resendButton = document.getElementById(
      "resend-otp-button"
    );

    if (resendButton) {

      if (!sessionStorage.getItem("auditores.resetSentAt")) {
        sessionStorage.setItem(
          "auditores.resetSentAt",
          Date.now().toString()
        );
      }

      updateOtpResendCountdown();

      otpResendTimer = setInterval(
        updateOtpResendCountdown,
        1000
      );
    }

    refreshDynamic();
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) target.scrollIntoView();
    }
  }
  function refreshDynamic() {
    const container = $("#admin-calendar");
    if (container) container.innerHTML = adminCalendarMarkup();
    const userCal = $("#user-calendar");
    if (userCal)
      userCal.innerHTML = userCalendarMarkup(userCalendarOffset);
    if ($("#my-reservation-list")) filterMyReservations();
    if ($("#admin-reservation-list")) filterAdminReservations();
    if ($("#log-list")) filterLogs();
    if ($("#feedback-list")) filterFeedback();
    if ($("#start-time")) updateTimeOptions();
  }
  function filterFeedback() {
    const term = ( $("#feedback-search")?.value || "" ).trim().toLowerCase();
    const rating = $("#feedback-rating")?.value || "";
    const sort = $("#feedback-sort")?.value || "newest";
    const rows = (D.state.feedbacks || []).map((item) => {
      const reservation = D.state.reservations.find((r) => r.id === item.reservationId) || {};
      const person = D.userById(item.userId) || {};
      return { ...item, reservation, person };
    }).filter((item) => {
      const haystack = [item.person.name, item.person.email, item.reservation.eventName, item.comment].join(" ").toLowerCase();
      return (!term || haystack.includes(term)) && (!rating || Number(item.rating) === Number(rating));
    });
    rows.sort((a, b) => {
      if (sort === "oldest") return new Date(a.createdAt) - new Date(b.createdAt);
      if (sort === "highest") return Number(b.rating) - Number(a.rating) || new Date(b.createdAt) - new Date(a.createdAt);
      if (sort === "lowest") return Number(a.rating) - Number(b.rating) || new Date(b.createdAt) - new Date(a.createdAt);
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
    const list = $("#feedback-list");
    if (!list) return;
    list.innerHTML = rows.length ? rows.map((item) => {
      const stars = "★".repeat(Math.max(0, Math.min(5, Number(item.rating) || 0))) + "☆".repeat(5 - Math.max(0, Math.min(5, Number(item.rating) || 0)));
      return '<article class="card feedback-admin-card"><div class="feedback-admin-top"><div><h3>' + esc(item.person.name || "Unknown user") + '</h3><p class="muted">' + esc(item.person.email || "") + '</p></div><strong class="feedback-stars" aria-label="' + esc(item.rating) + ' out of 5 stars">' + stars + '</strong></div><p class="feedback-event"><strong>' + esc(item.reservation.eventName || "Reservation") + '</strong>' + (item.reservation.date ? ' · ' + esc(fmtDate(item.reservation.date)) : '') + '</p><p class="feedback-comment">' + esc(item.comment || "No written comment.") + '</p><p class="muted feedback-date">Submitted ' + (item.createdAt ? new Date(item.createdAt).toLocaleString() : "") + '</p></article>';
    }).join("") : '<div class="empty-state"><strong>No feedback found</strong>Feedback submitted by users will appear here after their auditorium reservations.</div>';
  }

  function updateTimeOptions() {
    const date = $("#booking-date")?.value || "";
    const start = $("#start-time");
    const end = $("#end-time");
    if (!start || !end) return;

    const startOptions = Array.from(start.options).filter((option) => option.value);
    const endOptions = Array.from(end.options).filter((option) => option.value);
    const selectedStart = start.value;
    const selectedStartMinutes = timeToMinutes(selectedStart);

    startOptions.forEach((option) => {
      const startMinutes = timeToMinutes(option.value);
      const isPast = date === isoDay(new Date()) && new Date(date + "T" + option.value + ":00").getTime() <= Date.now();
      const insideOccupiedRange = apiOccupiedReservations.some((item) => item.date === date && startMinutes >= timeToMinutes(item.startTime) && startMinutes < timeToMinutes(item.endTime));
      const insideBlockedRange = apiBlockedSchedules.some((item) => item.date === date && startMinutes >= timeToMinutes(item.startTime) && startMinutes < timeToMinutes(item.endTime));
      const possibleEnd = endOptions.some((endOption) => {
        const endMinutes = timeToMinutes(endOption.value);
        if (endMinutes < startMinutes + CONFIG.MIN_DURATION_HOURS * 60) return false;
        if (date === isoDay(new Date()) && new Date(date + "T" + endOption.value + ":00").getTime() <= Date.now()) return false;
        return !intervalOverlaps(date, option.value, endOption.value);
      });
      option.disabled = !date || isPast || insideOccupiedRange || insideBlockedRange || !possibleEnd;
      option.classList.toggle("time-option-unavailable", option.disabled);
      option.title = option.disabled ? "This start time is unavailable or cannot fit the minimum reservation duration." : "Available start time";
    });

    endOptions.forEach((option) => {
      const endMinutes = timeToMinutes(option.value);
      const isPast = date === isoDay(new Date()) && new Date(date + "T" + option.value + ":00").getTime() <= Date.now();
      const tooShort = selectedStartMinutes < 0 || endMinutes < selectedStartMinutes + CONFIG.MIN_DURATION_HOURS * 60;
      const overlapsOccupied = selectedStartMinutes >= 0 && intervalOverlaps(date, selectedStart, option.value);
      option.disabled = !date || isPast || tooShort || overlapsOccupied;
      option.classList.toggle("time-option-unavailable", option.disabled);
      option.title = option.disabled ? "This end time conflicts with an occupied/blocked slot or is shorter than the minimum duration." : "Available end time";
    });

    if (end.value && end.selectedOptions[0]?.disabled) end.value = "";
  }
  function setCount(id, value) {
    const node = $(id);
    if (node) node.textContent = value;
  }
  function filterMyReservations() {
    const list = $("#my-reservation-list"),
      past = $("#user-history");
    if (!list || !past) return;
    const status = $("#reservation-filter")?.value || "All",
      search = ($("#reservation-search")?.value || "").toLowerCase(),
      from = $("#from-date")?.value || "",
      to = $("#to-date")?.value || "";
    const filtering = status !== "All" || search || from || to;
    const mine = D.state.reservations.filter(
      (r) =>
        r.userId === user.id &&
        (status === "All" || r.status === status) &&
        r.eventName.toLowerCase().includes(search) &&
        (!from || r.date >= from) &&
        (!to || r.date <= to),
    );
    const current = mine
      .filter(isQueueReservation)
      .sort(
        (a, b) =>
          Number(a.status !== "Pending") - Number(b.status !== "Pending") ||
          a.date.localeCompare(b.date),
      );
    const previous = mine
      .filter(isHistoryReservation)
      .sort((a, b) => b.date.localeCompare(a.date));
    list.innerHTML = current.length
      ? current.map((r) => reservationCard(r, { allowCancel: true })).join("")
      : '<div class="empty-state"><strong>No current reservations</strong>' +
        (filtering
          ? "Nothing here matches your filters."
          : 'You have no pending or upcoming reservations. <a href="' +
            userPaths.reserve +
            '">Request a reservation</a>.') +
        "</div>";
    past.innerHTML = timeline(
      previous,
      false,
      '<div class="empty-state"><strong>No past reservations</strong>' +
        (filtering
          ? "Nothing here matches your filters."
          : "Completed reservations and closed requests will appear here.") +
        "</div>",
    );
    setCount("#current-count", current.length);
    setCount("#past-count", previous.length);
  }
  function filterLogs() {
    const term = ($("#log-search")?.value || "").toLowerCase(),
      action = $("#log-action")?.value || "";
    const rows = D.state.logs.filter(
      (x) =>
        (!term ||
          (x.actor + " " + x.action + " " + x.details)
            .toLowerCase()
            .includes(term)) &&
        (!action || x.action === action),
    );
    $("#log-list").innerHTML = rows.length
      ? rows
          .map(
            (x) =>
              '<article class="list-row"><div><h3>' +
              esc(x.action) +
              "</h3><p>" +
              esc(x.actor) +
              " · " +
              new Date(x.timestamp).toLocaleString() +
              "</p><p>" +
              esc(x.details) +
              "</p></div></article>",
          )
          .join("")
      : '<div class="empty-state">No matching logs.</div>';
  }
  function showUserMenu(id) {
    const person = D.userById(id);
    if (!person) return;
    const history = D.state.reservations
      .filter((reservation) => reservation.userId === person.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const activeBan = person.banUntil && new Date(person.banUntil).getTime() > Date.now();
    openModal(
      esc(person.name) + " · " + esc(person.email),
      '<p>' + roleText(person) + ' · ' + badge(person.accountStatus) + '</p>' +
        '<div class="notice"><strong>Cancellation warnings:</strong> ' + Number(person.cancellationWarnings || 0) + ' / 2' +
        (activeBan ? '<p><strong>Booking ban active until:</strong> ' + esc(fmtDate(String(person.banUntil).slice(0, 10))) + '</p>' : '') +
        '<p class="muted">Each successful user cancellation adds one warning. Two warnings trigger a five-month booking ban.</p></div>' +
        '<h3>Reservation history</h3>' +
        (history.length ? '<div class="list">' + history.map((reservation) => reservationCard(reservation, { admin: true })).join('') + '</div>' : '<p class="muted">No reservations.</p>'),
      '<button class="secondary-button" data-action="close-modal">Close</button>',
      true,
    );
  }
  async function handleAction(action, target) {
    const id = target.dataset.id;
    if (action === "menu") {
      $("#main-nav").classList.add("open");
      $(".mobile-scrim").classList.add("open");
    }
    if (action === "close-menu") {
      $("#main-nav")?.classList.remove("open");
      $(".mobile-scrim")?.classList.remove("open");
    }
    if (action === "logout") {
      D.logout();
      localStorage.removeItem(API_TOKEN_KEY);
      location.href = "login.html";
    }
    if (action === "toggle-password") {
      const input = target.previousElementSibling;
      input.type = input.type === "password" ? "text" : "password";
      const label =
        input.type === "password"
          ? target.dataset.labelHidden || "Show"
          : target.dataset.labelVisible || "Hide";
      const accessibleLabel =
        input.type === "password"
          ? target.dataset.ariaHidden || label
          : target.dataset.ariaVisible || label;
      target.textContent = label;
      target.setAttribute("aria-label", accessibleLabel);
    }
    if (action === "select-date") {
      location.href =
        userPaths.reserve + "?date=" + encodeURIComponent(target.dataset.date);
    }
    if (action === "user-calendar-prev" || action === "user-calendar-next") {
      userCalendarOffset = Number(target.dataset.offset);
      const month = new Date();
      month.setDate(1);
      month.setMonth(month.getMonth() + userCalendarOffset);
      try {
        await loadAvailabilityForMonth(month);
      } catch (error) {
        availabilityLoadError = error.message || "Unable to refresh availability.";
        toast("Could not refresh availability: " + availabilityLoadError);
      }
      refreshDynamic();
    }
    if (action === "admin-calendar-prev") {
      adminCalendarOffset--;
      refreshDynamic();
    }
    if (action === "admin-calendar-next") {
      adminCalendarOffset++;
      refreshDynamic();
    }
    if (action === "edit-date") showDateModal(target.dataset.date);
    if (action === "user-menu") showUserMenu(id);
    if (action === "approve") showApproveModal(id);
    if (action === "reject") showRejectModal(id);
    if (action === "cancel-reservation") cancelReservation(id, false);
    if (action === "admin-cancel-reservation") cancelReservation(id, true);
    if (action === "simulate-race") simulateRace();
    if (action === "warn-user" || action === "ban-user")
      showRestrictionModal(id, action);
  }
  function showDateModal(date) {
    const current = D.state.blockedDates.find((x) => x.date === date);
    openModal(
      fmtDate(date),
      '<form id="date-form" class="form-stack"><label class="field">Availability<select name="availability"><option value="available" ' +
        (!current ? "selected" : "") +
        '>Available</option><option value="blocked" ' +
        (current ? "selected" : "") +
        '>Blocked</option></select></label><label class="field">Optional note<textarea name="note">' +
        esc(current ? current.note : "") +
        "</textarea></label></form>",
      '<button class="secondary-button" data-action="close-modal">Cancel</button><button class="primary-button" data-action="save-date" data-date="' +
        date +
        '">Save changes</button>',
    );
  }
  function showApproveModal(id) {
    const r = D.state.reservations.find((x) => x.id === id);
    if (!r) return;
    const conflicts = D.state.reservations.filter(
      (x) =>
        x.id !== id &&
        x.date === r.date &&
        x.status === "Pending" &&
        r.startTime < x.endTime &&
        r.endTime > x.startTime,
    );
    openModal(
      "Approve this reservation?",
      "<p>The slot will be reserved and the user notified.</p>" +
        (conflicts.length
          ? '<p class="notice">Caution: ' +
            conflicts.length +
            " other pending request(s) overlap this slot. Approving this request will flag them as conflicting.</p>"
          : "") +
        "<p><strong>" +
        esc(r.eventName) +
        "</strong> · " +
        fmtDate(r.date) +
        " · " +
        fmtTime(r.startTime) +
        "–" +
        fmtTime(r.endTime) +
        "</p>",
      '<button class="secondary-button" data-action="close-modal">Cancel</button><button class="primary-button" data-action="confirm-approve" data-id="' +
        id +
        '">Approve</button>',
    );
  }
  function showRejectModal(id) {
    openModal(
      "Reject reservation",
      "<p>Provide a reason for the requester. At least " +
        CONFIG.REJECTION_REASON_MIN_LENGTH +
        ' characters.</p><label class="field">Reason<textarea id="reject-reason" minlength="' +
        CONFIG.REJECTION_REASON_MIN_LENGTH +
        '" required></textarea></label><p class="form-message"></p>',
      '<button class="secondary-button" data-action="close-modal">Cancel</button><button class="danger-button" data-action="confirm-reject" data-id="' +
        id +
        '">Reject request</button>',
    );
  }
  function showRestrictionModal(id, action) {
    const banning = action === "ban-user";
    openModal(
      banning
        ? "Are you sure you want to ban this account for 5 months?"
        : "Are you sure you want to give a warning to this account?",
      '<label class="field">Restriction description<textarea id="restriction-reason" required minlength="' +
        CONFIG.RESTRICTION_REASON_MIN_LENGTH +
        '" placeholder="Explain why this account is being restricted"></textarea></label><p class="form-message"></p>',
      '<button class="secondary-button" data-action="close-modal">Cancel</button><button class="primary-button" data-action="confirm-restriction" data-id="' +
        id +
        '" data-ban="' +
        banning +
        '">Yes, continue</button>',
    );
  }
  function cancelReservation(id, isAdminAction) {
    const reservation = D.state.reservations.find((item) => item.id === id);
    if (!reservation || !["Pending", "Approved"].includes(reservation.status)) return;
    const submitted = new Date(reservation.submittedAt || 0).getTime();
    const left = CONFIG.CANCEL_WINDOW_MINUTES * 60000 - (Date.now() - submitted);
    if (!isAdminAction && (!Number.isFinite(submitted) || left <= 0)) {
      toast("The 60-minute cancellation window has ended. Please contact the administrator.");
      filterMyReservations();
      return;
    }

    const warningCount = Number(apiCurrentUser?.cancellation_warnings ?? user?.cancellationWarnings ?? 0);
    const policy = isAdminAction
      ? '<div class="notice cancellation-policy-notice"><strong>Administrator cancellation</strong><p>This action can be used after the user&#39;s 60-minute cancellation window. It requires a reason and does not add a cancellation warning to the requester.</p></div>'
      : '<p class="muted">Current cancellation warnings: <strong>' + warningCount + '</strong> of 2.</p><div class="notice cancellation-policy-notice"><strong>Important cancellation policy</strong><ul class="warning-list"><li>You may cancel within 60 minutes after submitting the reservation.</li><li>Every successful cancellation adds one warning to your account.</li><li>After two warnings, new reservation requests are blocked for five months.</li><li>Your cancellation reason will be saved and visible to the administrator.</li></ul></div>';
    openModal(
      isAdminAction ? "Cancel reservation as administrator?" : "Cancel this reservation?",
      '<p>Please provide a reason for cancelling <strong>' + esc(reservation.eventName) + '</strong>.</p>' +
        '<label class="field" for="cancellation-reason">Cancellation reason <span aria-hidden="true">*</span><textarea id="cancellation-reason" rows="4" minlength="3" maxlength="5000" required placeholder="Explain why this reservation is being cancelled..."></textarea></label>' +
        policy +
        '<p class="form-message" aria-live="polite"></p>',
      '<button class="secondary-button" data-action="close-modal">Keep reservation</button><button class="danger-button" data-action="confirm-cancel" data-admin="' + Boolean(isAdminAction) + '" data-id="' + esc(id) + '">Confirm cancellation</button>',
    );
  }
  function simulateRace() {
    const date = isoDay(addDays(new Date(), 60)),
      test = {
        eventName: "Race check A",
        date,
        startTime: "18:00",
        endTime: "19:00",
        userId: user.id,
        purpose: "Development race simulation",
      };
    const first = D.saveReservation(Object.assign({}, test));
    const second = D.saveReservation(
      Object.assign({}, test, {
        eventName: "Race check B",
        userId: D.state.users.find((x) => !x.isAdmin && x.id !== user.id).id,
      }),
    );
    toast(
      first.ok && !second.ok
        ? "Race check passed: first request saved; overlapping request rejected."
        : "Race check did not produce the expected result.",
    );
  }
  function bind() {
    document.addEventListener("click", async (event) => {
      const target = event.target.closest("[data-action]");
      if (!target) return;
      event.preventDefault();
      const action = target.dataset.action;
      if (action === "close-modal") {
        closeModal();
        return;
      }
      if (action === "save-date") {
        const form = $("#date-form"),
          date = target.dataset.date,
          availability = new FormData(form).get("availability"),
          note = new FormData(form).get("note");
        D.state.blockedDates = D.state.blockedDates.filter(
          (x) => x.date !== date,
        );
        if (availability === "blocked")
          D.state.blockedDates.push({ date, note: String(note || "").trim() });
        D.log(
          user.name,
          availability === "blocked" ? "Date blocked" : "Date unblocked",
          date + (note ? " · " + note : ""),
        );
        closeModal();
        refreshDynamic();
        return;
      }
      if (action === "confirm-approve") {
        const id = target.dataset.id;
        try {
          await apiRequest("/reservations/" + encodeURIComponent(id) + "/approve", {
            method: "PATCH"
          });
          closeModal();
          location.reload();
        } catch (error) {
          toast("Could not approve reservation: " + error.message);
        }
        return;
      }
      if (action === "confirm-reject") {
        const reason = $("#reject-reason").value.trim(),
          msg = $(".modal-card .form-message");
        if (reason.length < CONFIG.REJECTION_REASON_MIN_LENGTH) {
          msg.className = "inline-error";
          msg.textContent =
            "Please enter at least " +
            CONFIG.REJECTION_REASON_MIN_LENGTH +
            " characters.";
          return;
        }
        try {
          await apiRequest("/reservations/" + encodeURIComponent(target.dataset.id) + "/reject", {
            method: "PATCH",
            body: JSON.stringify({ rejection_reason: reason })
          });
          closeModal();
          location.reload();
        } catch (error) {
          msg.className = "inline-error";
          msg.textContent = "Could not reject reservation: " + error.message;
        }
        return;
      }
      if (action === "confirm-cancel") {
        const reservation = D.state.reservations.find((item) => item.id === target.dataset.id);
        const reasonField = $("#cancellation-reason");
        const message = $(".modal-card .form-message");
        const reason = String(reasonField?.value || "").trim();
        const left = reservation
          ? CONFIG.CANCEL_WINDOW_MINUTES * 60000 - (Date.now() - new Date(reservation.submittedAt).getTime())
          : 0;
        const isAdminAction = target.dataset.admin === "true";
        if (!reservation || (!isAdminAction && left <= 0)) {
          closeModal();
          toast("The 60-minute cancellation window has ended. Please contact the administrator.");
          return;
        }
        if (reason.length < 3) {
          if (message) {
            message.className = "inline-error";
            message.textContent = "Please enter a cancellation reason of at least 3 characters.";
          }
          reasonField?.focus();
          return;
        }
        target.disabled = true;
        target.textContent = "Cancelling...";
        try {
          await apiRequest("/reservations/" + encodeURIComponent(target.dataset.id) + "/cancel", {
            method: "PATCH",
            body: JSON.stringify({ cancellation_reason: reason })
          });
          closeModal();
          location.reload();
        } catch (error) {
          target.disabled = false;
          target.textContent = "Confirm cancellation";
          if (message) {
            message.className = "inline-error";
            message.textContent = error.message || "Could not cancel reservation.";
          }
        }
        return;
      }
      if (action === "confirm-restriction") {
        const reason = $("#restriction-reason").value.trim(),
          msg = $(".modal-card .form-message");
        if (reason.length < CONFIG.RESTRICTION_REASON_MIN_LENGTH) {
          msg.className = "inline-error";
          msg.textContent =
            "Please enter at least " +
            CONFIG.RESTRICTION_REASON_MIN_LENGTH +
            " characters.";
          return;
        }
        const person = D.userById(target.dataset.id),
          banning = target.dataset.ban === "true";
        person.accountStatus = banning ? "Banned" : "Warned";
        person.restrictionReason = reason;
        if (banning) {
          const until = new Date();
          until.setMonth(until.getMonth() + CONFIG.BAN_LENGTH_MONTHS);
          person.banUntil = isoDay(until);
        }
        D.log(
          user.name,
          banning ? "User banned" : "User warned",
          person.email +
            " · " +
            reason +
            (person.banUntil ? " · until " + person.banUntil : ""),
        );
        D.persist();
        closeModal();
        location.reload();
        return;
      }
      if (action === "approve-account" || action === "reject-account") {
        try {
          await apiRequest("/users/" + encodeURIComponent(target.dataset.id), {
            method: "PATCH",
            body: JSON.stringify({ account_status: action === "approve-account" ? "APPROVED" : "REJECTED" })
          });
          await loadAdminApplications();
          toast(action === "approve-account" ? "Account approved in MySQL." : "Account rejected in MySQL.");
        } catch (error) { toast("Could not update account: " + error.message); }
        return;
      }
      if (action === "refresh-applications") { await loadAdminApplications(); return; }
      handleAction(action, target);
    });
    document.addEventListener("change", (event) => {

      // Keep the role selection for reservation requests.
      if (event.target.id === "booking-role") {
        const field = $(".org-field");

        field.hidden = event.target.value !== "Organization";

        $("#booking-org").required = !field.hidden;
      }

      if (event.target.name === "accountType") {
        $("#login-form input[name=email]").placeholder =
          event.target.value === "admin"
            ? "admin@auditores.test"
            : "you@gmail.com";
      }

      if (event.target.id === "start-time") {
        updateTimeOptions();
      }

      if (
        ["reservation-filter", "from-date", "to-date"].includes(event.target.id)
      ) {
        filterMyReservations();
      }

      if (
        ["admin-status", "admin-user", "admin-date"].includes(event.target.id)
      ) {
        filterAdminReservations();
      }

      if (event.target.id === "log-action") {
        filterLogs();
      }

      if (["feedback-rating", "feedback-sort"].includes(event.target.id)) {
        filterFeedback();
      }
    });
    document.addEventListener("input", (event) => {
      if (event.target.id === "reservation-search") filterMyReservations();
      if (event.target.id === "user-search") filterUsers();
      if (event.target.id === "log-search") filterLogs();
      if (event.target.id === "feedback-search") filterFeedback();
      if (event.target.id === "admin-reservation-search")
        filterAdminReservations();
    });
    document.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.target,
        message = form.querySelector(".form-message");
      if (form.classList.contains("feedback-form")) {
        const data = new FormData(form);
        const result = D.submitFeedback({
          reservationId: form.dataset.reservationId,
          rating: data.get("rating"),
          comment: data.get("comment"),
        });
        if (!result.ok) {
          if (message) { message.className = "inline-error"; message.textContent = result.message; }
          return;
        }
        toast("Thank you! Your feedback has been submitted.");
        refreshDynamic();
        return;
      }
      if (form.id === "login-form") {
        const data = new FormData(form),
          email = String(data.get("email") || "").trim(),
          password = String(data.get("password") || ""),
          isAdmin = data.get("accountType") === "admin";
        const validEmail = isAdmin
          ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(email)
          : /^[^\s@]+@gmail\.com$/i.test(email);
        if (!validEmail) {
          message.className = "inline-error";
          message.textContent = isAdmin
            ? "Enter a valid email address."
            : "Enter a valid Gmail address.";
          return;
        }
        try {
          const result = await apiRequest("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
          const signedIn = storeApiSession(result);
          if (Boolean(signedIn.isAdmin) !== isAdmin) {
            localStorage.removeItem(API_TOKEN_KEY);
            D.state.session = null; D.persist();
            throw new Error("Choose the correct account type.");
          }
          location.href = signedIn.isAdmin ? adminPaths.dashboard : userPaths.dashboard;
        } catch (error) {
          message.className = "inline-error";
          message.textContent = error.message;
        }
        return;
      }
      
      if (form.id === "register-form") {
        const data = new FormData(form);

        const email = String(data.get("email") || "").trim();
        const password = String(data.get("password") || "");
        const confirm = String(data.get("confirm") || "");

        let error = "";

        if (!/^[^\s@]+@gmail\.com$/i.test(email)) {
          error = "Use a valid Gmail address.";
        } else if (password.length < 8) {
          error = "Password must be at least 8 characters.";
        } else if (password !== confirm) {
          error = "Passwords do not match.";
        } else if (!data.get("terms")) {
          error = "Please accept the terms to continue.";
        }

        if (error) {
          message.className = "inline-error";
          message.textContent = error;
          return;
        }

        const fullName = String(data.get("name") || "").trim();
        const nameParts = fullName.split(/\s+/).filter(Boolean);

        if (nameParts.length < 2) {
          message.className = "inline-error";
          message.textContent =
            "Please enter both your first name and last name.";
          return;
        }

        const first_name = nameParts.shift();
        const last_name = nameParts.join(" ");

        try {
          await apiRequest("/auth/register", {
            method: "POST",
            body: JSON.stringify({
              first_name,
              last_name,
              email,
              password
            })
          });

          location.href =
            "login.html?message=" +
            encodeURIComponent(
              "Account application submitted. You can sign in after an administrator approves it."
            );

        } catch (apiError) {
          message.className = "inline-error";
          message.textContent = apiError.message;
        }

        return;
      }


      if (form.id === "forgot-email-form") {
        const data = new FormData(form);

        const email = String(
          data.get("email") || ""
        ).trim().toLowerCase();

        const button = form.querySelector(
          'button[type="submit"]'
        );

        if (!/^[^\s@]+@gmail\.com$/i.test(email)) {
          message.className = "inline-error";
          message.textContent = "Enter a valid Gmail address.";
          return;
        }

        button.disabled = true;
        button.textContent = "Sending OTP...";

        try {
          await apiRequest("/auth/forgot-password", {
            method: "POST",
            body: JSON.stringify({ email })
          });

          sessionStorage.setItem(
            "auditores.resetEmail",
            email
          );

          sessionStorage.setItem(
            "auditores.resetStage",
            "2"
          );

          sessionStorage.setItem(
            "auditores.resetSentAt",
            Date.now().toString()
          );

          sessionStorage.removeItem(
            "auditores.resetToken"
          );

          sessionStorage.removeItem(
            "auditores.resetMessage"
          );

          location.reload();

        } catch (error) {
          message.className = "inline-error";
          message.textContent = error.message;

          button.disabled = false;
          button.textContent = "Send OTP →";
        }

        return;
      }


      
      if (form.id === "reset-code-form") {
        const data = new FormData(form);

        const otp = String(data.get("otp") || "").trim();

        const email =
          sessionStorage.getItem("auditores.resetEmail");

        if (!/^[0-9]{6}$/.test(otp)) {
          message.className = "inline-error";
          message.textContent = "Enter a valid six-digit OTP.";
          return;
        }

        try {
          const result = await apiRequest(
            "/auth/verify-reset-otp",
            {
              method: "POST",
              body: JSON.stringify({
                email,
                otp
              })
            }
          );

          // Save the temporary authorization token
          sessionStorage.setItem(
            "auditores.resetToken",
            result.resetToken
          );

          sessionStorage.setItem(
            "auditores.resetStage",
            "3"
          );

          location.reload();

        } catch (error) {
          message.className = "inline-error";
          message.textContent = error.message;
        }

        return;
      }


      if (form.id === "resend-otp-form") {

        const email = sessionStorage.getItem(
          "auditores.resetEmail"
        );

        const sentAt = Number(
          sessionStorage.getItem("auditores.resetSentAt") || 0
        );

        const button = form.querySelector("button");

        // Check if the cooldown is still active
        if (Date.now() - sentAt < 60000) {
          message.className = "inline-error";
          message.textContent =
            "Please wait before requesting another OTP.";

          updateOtpResendCountdown();
          return;
        }

        if (!email) {
          message.className = "inline-error";
          message.textContent =
            "Your reset session has expired. Start again.";
          return;
        }

        button.disabled = true;
        button.textContent = "Sending OTP...";

        try {

          await apiRequest("/auth/forgot-password", {
            method: "POST",
            body: JSON.stringify({ email })
          });

          // Start a new 60-second countdown
          sessionStorage.setItem(
            "auditores.resetSentAt",
            Date.now().toString()
          );

          message.className = "message";
          message.textContent =
            "Request received. If eligible, a new OTP will be sent to your Gmail.";

          updateOtpResendCountdown();

        } catch (error) {

          message.className = "inline-error";
          message.textContent = error.message;

          updateOtpResendCountdown();
        }

        return;
      }



      if (form.id === "reset-password-form") {
        const data = new FormData(form);

        const password = String(data.get("password") || "");
        const confirm = String(data.get("confirm") || "");

        const email =
          sessionStorage.getItem("auditores.resetEmail");

        const resetToken =
          sessionStorage.getItem("auditores.resetToken");

        if (password.length < 8) {
          message.className = "inline-error";
          message.textContent =
            "Password must be at least 8 characters.";
          return;
        }

        if (password !== confirm) {
          message.className = "inline-error";
          message.textContent = "Passwords do not match.";
          return;
        }

        if (!email || !resetToken) {
          message.className = "inline-error";
          message.textContent =
            "Your password reset session has expired. Start again.";
          return;
        }

        try {
          const result = await apiRequest(
            "/auth/reset-password",
            {
              method: "POST",
              body: JSON.stringify({
                email,
                resetToken,
                newPassword: password
              })
            }
          );

          sessionStorage.removeItem("auditores.resetEmail");
          sessionStorage.removeItem("auditores.resetToken");
          sessionStorage.removeItem("auditores.resetSentAt");

          sessionStorage.setItem(
            "auditores.resetStage",
            "4"
          );

          sessionStorage.setItem(
            "auditores.resetMessage",
            result.message
          );

          location.reload();

        } catch (error) {
          message.className = "inline-error";
          message.textContent = error.message;
        }

        return;
      }


      if (form.id === "reservation-form") {
        const data = new FormData(form),
          date = String(data.get("date")),
          start = String(data.get("startTime")),
          end = String(data.get("endTime")),
          role = String(data.get("role")),
          org = String(data.get("organization") || "");
        const now = new Date(),
          dateObject = new Date(date + "T00:00:00"),
          blocked = D.state.blockedDates.find((x) => x.date === date);
        let error = "";
        if (!date) error = "Choose an available reservation date.";
        else if (Number.isNaN(dateObject.getTime()) || date < isoDay(now))
          error = "Past dates cannot be reserved.";
        else if (blocked)
          error =
            "This date is blocked by the administrator" +
            (blocked.note ? ": " + blocked.note : "") +
            ".";
        else if (!start || !end) error = "Choose a start and end time.";
        else if (
          start < String(CONFIG.OPENING_HOUR).padStart(2, "0") + ":00" ||
          end > "22:00"
        )
          error = "Reservations are allowed between 8:00 AM and 10:00 PM.";
        else if (
          end.split(":").reduce((n, x) => n * 60 + Number(x), 0) -
            start.split(":").reduce((n, x) => n * 60 + Number(x), 0) <
          CONFIG.MIN_DURATION_HOURS * 60
        )
          error =
            "Reservation duration must be at least " +
            CONFIG.MIN_DURATION_HOURS +
            " hour(s), and the end must be after the start.";
        else if (
          date === isoDay(now) &&
          new Date(date + "T" + start + ":00") <= now
        )
          error = "Past times cannot be reserved.";
        else if (role === "Organization" && !org.trim())
          error = "Organization name is required.";
        if (error) {
          message.className = "inline-error";
          message.textContent = error;
          return;
        }
        if (intervalOverlaps(date, start, end)) {
          message.className = "inline-error";
          message.textContent = "That time overlaps an existing pending/approved reservation or an administrator-blocked slot. Please choose another time.";
          return;
        }
        try {
          const availability = await apiRequest("/availability/check?date=" + encodeURIComponent(date) + "&start_time=" + encodeURIComponent(start) + "&end_time=" + encodeURIComponent(end));
          if (!availability.available) {
            message.className = "inline-error";
            message.textContent = "That time is no longer available. Please choose another date or time.";
            await loadAvailabilityForMonth(new Date(date + "T12:00:00")).catch(() => {});
            updateTimeOptions();
            return;
          }
          await apiRequest("/reservations", {
            method: "POST",
            body: JSON.stringify({
              event_name: String(data.get("eventName") || "").trim(),
              reason: String(data.get("purpose") || "").trim(),
              reservation_date: date,
              start_time: start,
              end_time: end,
              requester_role: role,
              organization: role === "Organization" ? org.trim() : null
            })
          });

          location.href = userPaths.reservations;
        } catch (error) {
          message.className = "inline-error";
          message.textContent = error.message || "Could not submit your reservation. Please try again.";
        }
        return;
      }
      
      if (form.id === "change-password-form") {
        const data = new FormData(form);

        const currentPassword = String(
          data.get("current") || ""
        );

        const pw = String(data.get("next") || "");
        const confirm = String(data.get("confirm") || "");

        if (!currentPassword) {
          message.className = "inline-error";
          message.textContent = "Enter your current password.";
          return;
        }

        const strongPassword =
          /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9\s]).{8,}$/;

        if (!strongPassword.test(pw)) {
          message.className = "inline-error";
          message.textContent =
            "Password must contain at least 8 characters, including uppercase, lowercase, a number, and a special character.";
          return;
        }

        if (pw !== confirm) {
          message.className = "inline-error";
          message.textContent = "New passwords do not match.";
          return;
        }

        try {
          await apiRequest("/auth/change-password", {
            method: "PATCH",
            body: JSON.stringify({
              currentPassword: currentPassword,
              newPassword: pw
            })
          });

          D.log(
            user.name,
            "Password changed",
            "Password changed in profile"
          );

          D.persist();

          message.className = "message";
          message.textContent =
            "Password updated successfully.";

          form.reset();

        } catch (error) {
          message.className = "inline-error";
          message.textContent = error.message;
        }

        return;
      }

    });
  }
  function filterUsers() {
    const q = $("#user-search").value.toLowerCase();
    const items = D.state.users.filter(
      (x) =>
        !x.isAdmin &&
        (x.name + " " + x.email + " " + x.organization)
          .toLowerCase()
          .includes(q),
    );
    $("#user-list").innerHTML = items.length
      ? items.map(userCard).join("")
      : '<div class="empty-state">No matching accounts.</div>';
  }
  function filterAdminReservations() {
    const list = $("#admin-reservation-list"),
      past = $("#admin-history-list");
    if (!list || !past) return;
    const q = ($("#admin-reservation-search")?.value || "").toLowerCase(),
      status = $("#admin-status")?.value || "All",
      ownerId = $("#admin-user")?.value || "",
      date = $("#admin-date")?.value || "";
    const filtering = q || status !== "All" || ownerId || date;
    const items = D.state.reservations.filter((r) => {
      const owner = D.userById(r.userId);
      return (
        (status === "All" || r.status === status) &&
        (!ownerId || r.userId === ownerId) &&
        (!date || r.date === date) &&
        (!q ||
          (
            r.eventName +
            " " +
            (r.purpose || "") +
            " " +
            (owner ? owner.name + " " + owner.email : "")
          )
            .toLowerCase()
            .includes(q))
      );
    });
    const current = items
      .filter(isQueueReservation)
      .sort(
        (a, b) =>
          Number(newAdminIds.has(b.id)) - Number(newAdminIds.has(a.id)) ||
          new Date(b.submittedAt) - new Date(a.submittedAt),
      );
    const previous = items
      .filter(isHistoryReservation)
      .sort((a, b) => b.date.localeCompare(a.date));
    list.innerHTML = current.length
      ? current.map((r) => reservationCard(r, { admin: true })).join("")
      : '<div class="empty-state"><strong>No current reservations</strong>' +
        (filtering
          ? "Nothing here matches your filters."
          : "There are no pending or upcoming reservations.") +
        "</div>";
    past.innerHTML = timeline(
      previous,
      true,
      '<div class="empty-state"><strong>No past reservations</strong>' +
        (filtering
          ? "Nothing here matches your filters."
          : "Completed and closed requests will appear here.") +
        "</div>",
    );
    setCount("#current-count", current.length);
    setCount("#past-count", previous.length);
  }
  setup();
  setInterval(updateCountdowns, 1000);
})();
