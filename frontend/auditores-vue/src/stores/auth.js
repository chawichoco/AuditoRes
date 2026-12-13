import { defineStore } from "pinia";
import { apiRequest, API_TOKEN_KEY } from "../services/api.js";
import { useAppStore } from "./app.js";

export const useAuthStore = defineStore("auth", {
  actions: {
    async login({ email, password, isAdmin }) {
      const result = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (!result?.access_token || !result.user?.user_id)
        throw new Error("The server returned an invalid sign-in response.");

      const apiUser = result.user;
      const roleName = String(apiUser.role?.role_name || "").toLowerCase();
      const signedInAsAdmin = roleName === "admin";
      if (signedInAsAdmin !== isAdmin)
        throw new Error("Choose the correct account type.");

      localStorage.setItem(API_TOKEN_KEY, result.access_token);
      const id = `api-${apiUser.user_id}`;
      const localUser = {
        id,
        name: [apiUser.first_name, apiUser.last_name].filter(Boolean).join(" "),
        email: apiUser.email,
        role: signedInAsAdmin ? "Admin" : "User",
        isAdmin: signedInAsAdmin,
        accountStatus: "Active",
        password: "",
        createdAt: apiUser.created_at || new Date().toISOString(),
      };
      const appStore = useAppStore();
      const existingIndex = appStore.users.findIndex((user) => user.id === id);
      if (existingIndex >= 0) appStore.users[existingIndex] = localUser;
      else appStore.users.push(localUser);
      appStore.session = { userId: id };
      appStore.persist();
      return localUser;
    },
  },
});
