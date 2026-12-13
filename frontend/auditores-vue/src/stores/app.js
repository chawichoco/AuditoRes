import { defineStore } from "pinia";

const STORAGE_KEY = "auditores.mock-state.v1";
const CONFIG = Object.freeze({
  OPENING_HOUR: 8,
  CLOSING_HOUR: 22,
  MIN_DURATION_HOURS: 1,
  CANCEL_WINDOW_MINUTES: 60,
  BAN_LENGTH_MONTHS: 5,
  REJECTION_REASON_MIN_LENGTH: 10,
  RESTRICTION_REASON_MIN_LENGTH: 8,
  CANCELLATION_WARNINGS: Object.freeze([
    "Cancelling close to your reservation may add a warning to your account.",
    "Repeated cancellations may lead to booking restrictions.",
    "Two warnings may result in a ban of {BAN_LENGTH_MONTHS} months.",
  ]),
});

const localDay = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const dateOfMonth = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${dateOfMonth}`;
};
const day = (delta) => {
  const date = new Date();
  date.setDate(date.getDate() + delta);
  return localDay(date);
};
const stamp = (deltaMinutes) =>
  new Date(Date.now() + deltaMinutes * 60000).toISOString();
const demoBanUntil = () => {
  const date = new Date();
  date.setMonth(date.getMonth() + CONFIG.BAN_LENGTH_MONTHS);
  return localDay(date);
};
const uid = (prefix) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function initialState() {
  return {
    users: [
      {
        id: "admin-1",
        name: "AuditoRes Admin",
        email: "admin@auditores.test",
        password: "Admin123!",
        role: "Admin",
        accountStatus: "Active",
        createdAt: stamp(-90000),
        isAdmin: true,
      },
      {
        id: "admin-main",
        name: "AuditoRes Administrator",
        email: "admin@auditores.com",
        password: "AuditoResAdmin2026!",
        role: "Admin",
        accountStatus: "Active",
        createdAt: stamp(-85000),
        isAdmin: true,
      },
      {
        id: "user-1",
        name: "Alex Rivera",
        email: "alex@gmail.com",
        password: "User123!",
        role: "Staff",
        organization: "",
        accountStatus: "Active",
        createdAt: stamp(-40000),
      },
      {
        id: "user-2",
        name: "Jamie Santos",
        email: "jamie@gmail.com",
        password: "User123!",
        role: "Instructor",
        organization: "",
        accountStatus: "Warned",
        restrictionReason:
          "Please provide more notice when cancelling reservations.",
        createdAt: stamp(-30000),
      },
      {
        id: "user-3",
        name: "Morgan Lee",
        email: "morgan@gmail.com",
        password: "User123!",
        role: "Organization",
        organization: "Campus Creatives",
        accountStatus: "Banned",
        restrictionReason: "Repeated no-shows and late cancellations.",
        banUntil: demoBanUntil(),
        createdAt: stamp(-20000),
      },
      {
        id: "user-4",
        name: "Taylor Cruz",
        email: "taylor@gmail.com",
        password: "User123!",
        role: "Staff",
        organization: "",
        accountStatus: "Active",
        createdAt: stamp(-10000),
      },
    ],
    feedbacks: [],
    reservations: [
      {
        id: "r-1",
        userId: "user-1",
        eventName: "Design Society Forum",
        date: day(5),
        startTime: "10:00",
        endTime: "12:00",
        purpose: "Student organization forum",
        status: "Pending",
        submittedAt: stamp(-12),
        newForAdmin: true,
      },
      {
        id: "r-2",
        userId: "user-2",
        eventName: "Faculty Planning Session",
        date: day(5),
        startTime: "10:00",
        endTime: "11:30",
        purpose: "Department planning meeting",
        status: "Pending",
        submittedAt: stamp(-8),
        newForAdmin: true,
      },
      {
        id: "r-3",
        userId: "user-1",
        eventName: "CCIS Welcome Program",
        date: day(12),
        startTime: "13:00",
        endTime: "16:00",
        purpose: "Welcome event for incoming students",
        status: "Approved",
        submittedAt: stamp(-2000),
      },
      {
        id: "r-4",
        userId: "user-2",
        eventName: "Research Colloquium",
        date: day(-9),
        startTime: "09:00",
        endTime: "11:00",
        purpose: "Research presentations",
        status: "Completed",
        submittedAt: stamp(-20000),
      },
      {
        id: "r-5",
        userId: "user-1",
        eventName: "Community Workshop",
        date: day(-2),
        startTime: "14:00",
        endTime: "16:00",
        purpose: "Community skills workshop",
        status: "Rejected",
        rejectionReason:
          "The auditorium is already assigned to an institutional event.",
        submittedAt: stamp(-4000),
      },
      {
        id: "r-6",
        userId: "user-4",
        eventName: "Alumni Meet-up",
        date: day(-6),
        startTime: "15:00",
        endTime: "17:00",
        purpose: "Alumni networking session",
        status: "Cancelled",
        submittedAt: stamp(-9000),
        cancelledAt: stamp(-8500),
      },
      {
        id: "r-7",
        userId: "user-4",
        eventName: "Robotics Showcase",
        date: day(18),
        startTime: "09:00",
        endTime: "12:00",
        purpose: "Student project showcase",
        status: "Approved",
        submittedAt: stamp(-1800),
      },
    ],
    blockedDates: [{ date: day(8), note: "Facilities maintenance" }],
    logs: [
      {
        id: "log-1",
        timestamp: stamp(-12),
        actor: "Alex Rivera",
        action: "Reservation requested",
        details: "Design Society Forum",
      },
    ],
    session: null,
  };
}

function readState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return initialState();

    const parsed = JSON.parse(saved);
    if (
      !parsed ||
      !Array.isArray(parsed.users) ||
      !Array.isArray(parsed.reservations)
    )
      return initialState();
    if (!Array.isArray(parsed.feedbacks)) parsed.feedbacks = [];
    if (!Array.isArray(parsed.logs)) parsed.logs = [];
    if (!parsed.users.some((item) => item.email === "admin@auditores.com")) {
      parsed.users.push({
        id: "admin-main",
        name: "AuditoRes Administrator",
        email: "admin@auditores.com",
        password: "AuditoResAdmin2026!",
        role: "Admin",
        accountStatus: "Active",
        createdAt: stamp(-85000),
        isAdmin: true,
      });
    }
    return parsed;
  } catch (error) {
    console.error("Could not read the AuditoRes demo state.", error);
    return initialState();
  }
}

export const useAppStore = defineStore("app", {
  state: () => readState(),
  getters: {
    currentUser(state) {
      return state.session
        ? state.users.find((user) => user.id === state.session.userId) || null
        : null;
    },
  },
  actions: {
    persist() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.$state));
      } catch (error) {
        console.error("Could not save the AuditoRes demo state.", error);
        throw error;
      }
    },
    userById(id) {
      return this.users.find((user) => user.id === id);
    },
    log(actor, action, details) {
      this.logs.unshift({
        id: uid("log"),
        timestamp: new Date().toISOString(),
        actor: actor || "System",
        action,
        details,
      });
      this.persist();
    },
    overlap(date, start, end, excludeId) {
      return this.reservations.find(
        (reservation) =>
          reservation.id !== excludeId &&
          reservation.date === date &&
          ["Pending", "Approved"].includes(reservation.status) &&
          start < reservation.endTime &&
          end > reservation.startTime,
      );
    },
    saveReservation(reservation) {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const latest = JSON.parse(stored);
        if (
          !latest ||
          !Array.isArray(latest.reservations) ||
          !Array.isArray(latest.blockedDates)
        )
          throw new Error("The shared reservation state is invalid.");
        this.$patch(latest);
      }
      if (this.blockedDates.some((item) => item.date === reservation.date))
        return { ok: false, blocked: true };
      const conflict = this.overlap(
        reservation.date,
        reservation.startTime,
        reservation.endTime,
      );
      if (conflict) return { ok: false, conflict };

      reservation.id = uid("r");
      reservation.status = "Pending";
      reservation.submittedAt = new Date().toISOString();
      reservation.newForAdmin = true;
      this.reservations.unshift(reservation);
      const user = this.userById(reservation.userId);
      this.log(
        user ? user.name : "User",
        "Reservation requested",
        reservation.eventName,
      );
      return { ok: true, reservation };
    },
    submitFeedback(fields) {
      const reservation = this.reservations.find(
        (item) => item.id === fields.reservationId,
      );
      if (!reservation || reservation.userId !== this.currentUser?.id)
        return { ok: false, message: "Reservation not found." };
      const reservationEnd = new Date(
        `${reservation.date}T${reservation.endTime}:00`,
      );
      if (
        !["Completed", "Approved"].includes(reservation.status) ||
        reservationEnd.getTime() > Date.now()
      )
        return {
          ok: false,
          message:
            "Feedback is available after your approved auditorium booking has ended.",
        };
      if (
        this.feedbacks.some(
          (item) => item.reservationId === reservation.id,
        )
      )
        return {
          ok: false,
          message: "You have already submitted feedback for this reservation.",
        };
      const feedback = {
        id: uid("feedback"),
        reservationId: reservation.id,
        userId: this.currentUser.id,
        rating: Number(fields.rating),
        comment: String(fields.comment || "").trim(),
        createdAt: new Date().toISOString(),
      };
      if (
        !Number.isInteger(feedback.rating) ||
        feedback.rating < 1 ||
        feedback.rating > 5 ||
        feedback.comment.length < 3
      )
        return {
          ok: false,
          message:
            "Choose a rating and write at least 3 characters of feedback.",
        };
      this.feedbacks.unshift(feedback);
      this.log(
        this.currentUser.name,
        "Feedback submitted",
        `${reservation.eventName} · ${feedback.rating}/5 stars`,
      );
      this.persist();
      return { ok: true, feedback };
    },
    reset() {
      this.$patch(initialState());
      this.persist();
    },
    login(email, password, isAdmin) {
      const user = this.users.find(
        (item) =>
          item.email.toLowerCase() === email.toLowerCase() &&
          item.password === password &&
          Boolean(item.isAdmin) === isAdmin,
      );
      if (!user)
        return {
          ok: false,
          message:
            "We couldn't find an account with those details. Check your email, password and account type.",
        };
      if (user.accountStatus === "Pending")
        return {
          ok: false,
          message:
            "Your account is waiting for administrator approval. Please try again later.",
        };
      if (user.accountStatus === "Rejected")
        return {
          ok: false,
          message:
            "Your account application was not approved. Please contact the administrator.",
        };
      if (user.accountStatus === "Banned")
        return {
          ok: false,
          message:
            `This account is banned until ${user.banUntil || "further notice"}. ` +
            `Reason: ${user.restrictionReason || "Contact an administrator."}`,
        };
      this.session = { userId: user.id };
      this.log(user.name, "Login", `Account type: ${isAdmin ? "Admin" : "User"}`);
      return { ok: true, user };
    },
    logout() {
      const name = this.currentUser ? this.currentUser.name : "Unknown user";
      this.session = null;
      this.log(name, "Logout", "Signed out");
    },
    register(fields) {
      if (
        this.users.some(
          (user) => user.email.toLowerCase() === fields.email.toLowerCase(),
        )
      )
        return {
          ok: false,
          message: "An account with this email already exists.",
        };
      const user = {
        id: uid("user"),
        name: fields.name.trim(),
        email: fields.email.toLowerCase(),
        password: fields.password,
        role: fields.role,
        organization:
          fields.role === "Organization" ? fields.organization.trim() : "",
        accountStatus: "Pending",
        createdAt: new Date().toISOString(),
      };
      this.users.push(user);
      this.log(
        user.name,
        "Account application submitted",
        `${user.email} · ${user.role}${user.organization ? ` · ${user.organization}` : ""}`,
      );
      return { ok: true, user };
    },
  },
});

export { CONFIG };
