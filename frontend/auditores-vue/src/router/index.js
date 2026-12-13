import { createRouter, createWebHistory } from "vue-router";
import AuthView from "../views/AuthView.vue";
import AdminCalendarView from "../views/AdminCalendarView.vue";
import AdminDashboardView from "../views/AdminDashboardView.vue";
import AdminFeedbackView from "../views/AdminFeedbackView.vue";
import AdminLogsView from "../views/AdminLogsView.vue";
import AdminProfileView from "../views/AdminProfileView.vue";
import AdminReservationsView from "../views/AdminReservationsView.vue";
import AdminUsersView from "../views/AdminUsersView.vue";
import AdminApplicationsView from "../views/AdminApplicationsView.vue";
import AuthenticatedLayout from "../layouts/AuthenticatedLayout.vue";
import UserDashboardView from "../views/UserDashboardView.vue";
import UserCalendarView from "../views/UserCalendarView.vue";
import ReservationRequestView from "../views/ReservationRequestView.vue";
import UserReservationsView from "../views/UserReservationsView.vue";
import UserReviewsView from "../views/UserReviewsView.vue";
import UserProfileView from "../views/UserProfileView.vue";
import { API_TOKEN_KEY } from "../services/api.js";
import { useAppStore } from "../stores/app.js";

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior(to) {
    return to.hash ? { el: to.hash } : { top: 0 };
  },
  routes: [
    { path: "/", redirect: "/login" },
    {
      path: "/login",
      name: "login",
      component: AuthView,
      meta: { title: "Welcome to AuditoRes", pageType: "login" },
    },
    {
      path: "/register",
      name: "register",
      component: AuthView,
      meta: { title: "Create account", pageType: "register" },
    },
    {
      path: "/forgot-password",
      name: "forgot-password",
      component: AuthView,
      meta: { title: "Forgot password?", pageType: "forgot" },
    },
    {
      path: "/user",
      component: AuthenticatedLayout,
      meta: { requiresAuth: true, role: "user" },
      children: [
        { path: "", redirect: { name: "user-dashboard" } },
        { path: "dashboard", name: "user-dashboard", component: UserDashboardView, meta: { title: "Dashboard" } },
        { path: "calendar", name: "user-calendar", component: UserCalendarView, meta: { title: "Calendar" } },
        { path: "reservation", name: "user-reservation", component: ReservationRequestView, meta: { title: "Request reservation" } },
        { path: "reservations", name: "user-reservations", component: UserReservationsView, meta: { title: "My reservations" } },
        { path: "history", redirect: { name: "user-reservations", hash: "#past-reservations" } },
        { path: "reviews", name: "user-reviews", component: UserReviewsView, meta: { title: "My reviews" } },
        { path: "profile", name: "user-profile", component: UserProfileView, meta: { title: "My profile" } },
      ],
    },
    {
      path: "/admin",
      component: AuthenticatedLayout,
      meta: { requiresAuth: true, role: "admin" },
      children: [
        { path: "", redirect: { name: "admin-dashboard" } },
        { path: "dashboard", name: "admin-dashboard", component: AdminDashboardView, meta: { title: "Dashboard" } },
        { path: "reservations", name: "admin-reservations", component: AdminReservationsView, meta: { title: "Reservations" } },
        { path: "history", redirect: { name: "admin-reservations", hash: "#past-reservations" } },
        { path: "calendar", name: "admin-calendar", component: AdminCalendarView, meta: { title: "Calendar" } },
        { path: "feedback", name: "admin-feedback", component: AdminFeedbackView, meta: { title: "Feedback" } },
        { path: "applications", name: "admin-applications", component: AdminApplicationsView, meta: { title: "Account applications" } },
        { path: "users", name: "admin-users", component: AdminUsersView, meta: { title: "Users" } },
        { path: "logs", name: "admin-logs", component: AdminLogsView, meta: { title: "Logs" } },
        { path: "profile", name: "admin-profile", component: AdminProfileView, meta: { title: "Admin profile" } },
      ],
    },
    { path: "/:pathMatch(.*)*", redirect: "/login" },
  ],
});

router.beforeEach((to) => {
  const protectedRoute = to.matched.find((record) => record.meta.requiresAuth);
  if (!protectedRoute) return true;

  const appStore = useAppStore();
  const currentUser = appStore.currentUser;
  if (!currentUser || !localStorage.getItem(API_TOKEN_KEY))
    return { name: "login", query: { redirect: to.fullPath } };

  const isAdmin = Boolean(currentUser.isAdmin) || currentUser.role === "Admin";
  if (protectedRoute.meta.role === "admin" && !isAdmin)
    return { name: "user-dashboard" };
  if (protectedRoute.meta.role === "user" && isAdmin)
    return { name: "admin-dashboard" };

  return true;
});

export default router;
