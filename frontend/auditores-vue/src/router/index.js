import { createRouter, createWebHistory } from "vue-router";
import AuthView from "../views/AuthView.vue";
import AdminApplicationsView from "../views/AdminApplicationsView.vue";
import AuthenticatedLayout from "../layouts/AuthenticatedLayout.vue";
import PagePlaceholder from "../views/PagePlaceholder.vue";
import { API_TOKEN_KEY } from "../services/api.js";
import { useAppStore } from "../stores/app.js";

const router = createRouter({
  history: createWebHistory(),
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
        { path: "dashboard", name: "user-dashboard", component: PagePlaceholder, meta: { title: "Dashboard" } },
        { path: "calendar", name: "user-calendar", component: PagePlaceholder, meta: { title: "Calendar" } },
        { path: "reservation", name: "user-reservation", component: PagePlaceholder, meta: { title: "Request reservation" } },
        { path: "reservations", name: "user-reservations", component: PagePlaceholder, meta: { title: "My reservations" } },
        { path: "history", redirect: { name: "user-reservations", hash: "#past-reservations" } },
        { path: "reviews", name: "user-reviews", component: PagePlaceholder, meta: { title: "My reviews" } },
        { path: "profile", name: "user-profile", component: PagePlaceholder, meta: { title: "My profile" } },
      ],
    },
    {
      path: "/admin",
      component: AuthenticatedLayout,
      meta: { requiresAuth: true, role: "admin" },
      children: [
        { path: "", redirect: { name: "admin-dashboard" } },
        { path: "dashboard", name: "admin-dashboard", component: PagePlaceholder, meta: { title: "Dashboard" } },
        { path: "reservations", name: "admin-reservations", component: PagePlaceholder, meta: { title: "Reservations" } },
        { path: "history", redirect: { name: "admin-reservations", hash: "#past-reservations" } },
        { path: "calendar", name: "admin-calendar", component: PagePlaceholder, meta: { title: "Calendar" } },
        { path: "feedback", name: "admin-feedback", component: PagePlaceholder, meta: { title: "Feedback" } },
        { path: "applications", name: "admin-applications", component: AdminApplicationsView, meta: { title: "Account applications" } },
        { path: "users", name: "admin-users", component: PagePlaceholder, meta: { title: "Users" } },
        { path: "logs", name: "admin-logs", component: PagePlaceholder, meta: { title: "Logs" } },
        { path: "profile", name: "admin-profile", component: PagePlaceholder, meta: { title: "Admin profile" } },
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
