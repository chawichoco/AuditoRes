<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import ThemeToggle from "../components/ThemeToggle.vue";
import { apiRequest } from "../services/api.js";
import { useAppStore } from "../stores/app.js";
import { useAuthStore } from "../stores/auth.js";

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const authStore = useAuthStore();
const pageType = computed(() => route.meta.pageType);
const isLogin = computed(() => pageType.value === "login");
const isRegister = computed(() => pageType.value === "register");
const formError = ref("");
const submitting = ref(false);
const accountType = ref("user");
const showLoginPassword = ref(false);
const showPassword = ref(false);
const showConfirmPassword = ref(false);
const registrationMessage = computed(() =>
  typeof route.query.message === "string" ? route.query.message : "",
);
const form = reactive({
  loginEmail: "",
  loginPassword: "",
  name: "",
  email: "",
  password: "",
  confirm: "",
  terms: false,
  resetEmail: sessionStorage.getItem("auditores.resetEmail") || "",
  resetCode: "",
  newPassword: "",
  confirmNewPassword: "",
});
const resetStage = ref(Number(sessionStorage.getItem("auditores.resetStage") || 1));
const resetMessage = ref(sessionStorage.getItem("auditores.resetMessage") || "");
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
const gmailPattern = /^[^\s@]+@gmail\.com$/i;

function clearResetFlow() {
  sessionStorage.removeItem("auditores.resetStage");
  sessionStorage.removeItem("auditores.resetEmail");
  sessionStorage.removeItem("auditores.resetMessage");
  resetStage.value = 1;
  resetMessage.value = "";
  form.resetEmail = "";
}

onMounted(() => {
  if (isLogin.value && sessionStorage.getItem("auditores.resetStage") === "3")
    clearResetFlow();
});

watch(
  () => route.name,
  (name) => {
    formError.value = "";
    if (name === "login" && sessionStorage.getItem("auditores.resetStage") === "3")
      clearResetFlow();
  },
);

function setError(message) {
  formError.value = message;
}

async function submitLogin() {
  formError.value = "";
  const email = form.loginEmail.trim();
  const isAdmin = accountType.value === "admin";
  if (!(isAdmin ? emailPattern : gmailPattern).test(email)) {
    setError(isAdmin ? "Enter a valid email address." : "Enter a valid Gmail address.");
    return;
  }

  submitting.value = true;
  try {
    const signedIn = await authStore.login({
      email,
      password: form.loginPassword,
      isAdmin,
    });
    await router.replace({
      name: signedIn.isAdmin ? "admin-dashboard" : "user-dashboard",
    });
  } catch (error) {
    setError(error.message);
  } finally {
    submitting.value = false;
  }
}

async function submitRegistration() {
  formError.value = "";
  const email = form.email.trim();
  const password = form.password;
  const confirm = form.confirm;
  if (!form.name.trim() || form.name.trim().length < 2)
    return setError("Enter your full name.");
  if (!gmailPattern.test(email))
    return setError("Use a valid Gmail address.");
  if (password.length < 8)
    return setError("Password must be at least 8 characters.");
  if (password !== confirm) return setError("Passwords do not match.");
  if (!form.terms) return setError("Please accept the terms to continue.");

  const fullName = form.name.trim().split(/\s+/);
  const first_name = fullName.shift() || "";
  const last_name = fullName.join(" ") || "-";
  submitting.value = true;
  try {
    await apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        first_name,
        last_name,
        email: email.toLowerCase(),
        password,
      }),
    });
    await router.replace({
      name: "login",
      query: {
        message:
          "Account application submitted. You can sign in after an administrator approves it.",
      },
    });
  } catch (error) {
    setError(error.message);
  } finally {
    submitting.value = false;
  }
}

function submitResetEmail() {
  formError.value = "";
  const email = form.resetEmail.trim().toLowerCase();
  if (
    !gmailPattern.test(email) ||
    !appStore.users.some((user) => user.email.toLowerCase() === email)
  ) {
    setError("No account was found with that Gmail address.");
    return;
  }
  form.resetEmail = email;
  sessionStorage.setItem("auditores.resetEmail", email);
  sessionStorage.setItem("auditores.resetStage", "2");
  resetStage.value = 2;
}

function submitResetCode() {
  formError.value = "";
  if (form.resetCode !== "482913") {
    setError("That reset code is incorrect.");
    return;
  }
  if (form.newPassword.length < 8 || form.newPassword !== form.confirmNewPassword) {
    setError(
      form.newPassword.length < 8
        ? "Password must be at least 8 characters."
        : "Passwords do not match.",
    );
    return;
  }
  const target = appStore.users.find(
    (user) => user.email === sessionStorage.getItem("auditores.resetEmail"),
  );
  if (!target) {
    setError("Account not found. Restart password recovery.");
    return;
  }

  target.password = form.newPassword;
  appStore.log(target.name, "Password reset", "Password updated through demo recovery");
  appStore.persist();
  resetMessage.value = "Your password was reset successfully.";
  sessionStorage.setItem("auditores.resetStage", "3");
  sessionStorage.setItem("auditores.resetMessage", resetMessage.value);
  resetStage.value = 3;
}

function backToLogin() {
  if (sessionStorage.getItem("auditores.resetStage") === "3")
    clearResetFlow();
}
</script>

<template>
  <main
    class="auth-shell"
    :class="
      isLogin
        ? 'login-shell'
        : pageType === 'forgot'
          ? 'forgot-shell'
          : 'register-shell'
    "
  >
    <aside v-if="isLogin" class="auth-aside login-aside">
      <div class="auth-logo">
        <span class="brand-logo">
          <img src="/CCISLOGO.png" alt="CCIS logo" />
        </span>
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
        <template v-if="isLogin">
          <p class="eyebrow">ACCOUNT ACCESS</p>
          <h2>Welcome to AuditoRes</h2>
          <p class="muted">Choose an account type, then sign in.</p>
          <p v-if="registrationMessage" class="message" role="status">
            {{ registrationMessage }}
          </p>
          <form class="form-stack" novalidate @submit.prevent="submitLogin">
            <fieldset class="role-switch">
              <legend>Account type</legend>
              <label>
                <input v-model="accountType" type="radio" name="accountType" value="user" />
                <span>User</span>
              </label>
              <label>
                <input v-model="accountType" type="radio" name="accountType" value="admin" />
                <span>Admin</span>
              </label>
            </fieldset>
            <label class="field">
              Email address
              <input
                v-model="form.loginEmail"
                name="email"
                type="email"
                :placeholder="accountType === 'admin' ? 'admin@auditores.test' : 'you@gmail.com'"
                autocomplete="email"
                required
              />
            </label>
            <label class="field">
              Password
              <span class="password-wrap">
                <input
                  v-model="form.loginPassword"
                  name="password"
                  :type="showLoginPassword ? 'text' : 'password'"
                  autocomplete="current-password"
                  required
                />
                <button type="button" @click="showLoginPassword = !showLoginPassword">
                  {{ showLoginPassword ? "Hide" : "Show" }}
                </button>
              </span>
            </label>
            <p v-if="formError" class="inline-error" role="alert">{{ formError }}</p>
            <button class="primary-button" type="submit" :disabled="submitting">
              {{ submitting ? "Signing in…" : "Sign in →" }}
            </button>
          </form>
          <div class="auth-links">
            <RouterLink :to="{ name: 'register' }">Create account</RouterLink>
            <RouterLink :to="{ name: 'forgot-password' }">Forgot password?</RouterLink>
          </div>
        </template>

        <template v-else-if="isRegister">
          <p class="eyebrow">NEW ACCOUNT</p>
          <h2>Create account</h2>
          <form class="form-stack" novalidate @submit.prevent="submitRegistration">
            <label class="field">
              Full name
              <input v-model="form.name" name="name" required minlength="2" autocomplete="name" />
            </label>
            <label class="field">
              Gmail address
              <input
                v-model="form.email"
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
                    v-model="form.password"
                    name="password"
                    :type="showPassword ? 'text' : 'password'"
                    required
                    minlength="8"
                    autocomplete="new-password"
                  />
                  <button type="button" @click="showPassword = !showPassword">
                    {{ showPassword ? "Hide" : "Show" }}
                  </button>
                </span>
              </label>
              <label class="field">
                Confirm password
                <span class="password-wrap">
                  <input
                    v-model="form.confirm"
                    name="confirm"
                    :type="showConfirmPassword ? 'text' : 'password'"
                    required
                    autocomplete="new-password"
                  />
                  <button
                    type="button"
                    @click="showConfirmPassword = !showConfirmPassword"
                  >
                    {{ showConfirmPassword ? "Hide" : "Show" }}
                  </button>
                </span>
              </label>
            </div>
            <label class="terms-field">
              <input v-model="form.terms" type="checkbox" name="terms" required />
              <span>I agree to the terms and reservation guidelines.</span>
            </label>
            <p v-if="formError" class="inline-error" role="alert">{{ formError }}</p>
            <button class="primary-button" type="submit" :disabled="submitting">
              {{ submitting ? "Submitting…" : "Create account →" }}
            </button>
          </form>
          <div class="auth-links">
            <RouterLink :to="{ name: 'login' }">Back to login</RouterLink>
          </div>
        </template>

        <template v-else-if="resetStage === 1">
          <p class="eyebrow">RESET PASSWORD</p>
          <h2>Forgot password?</h2>
          <p class="muted">Enter the Gmail address on your account.</p>
          <form class="form-stack" @submit.prevent="submitResetEmail">
            <label class="field">
              Gmail address
              <input v-model="form.resetEmail" type="email" name="email" required />
            </label>
            <p v-if="formError" class="inline-error" role="alert">{{ formError }}</p>
            <button class="primary-button" type="submit">Send reset code →</button>
          </form>
          <div class="auth-links">
            <RouterLink :to="{ name: 'login' }" @click="backToLogin">
              Back to login
            </RouterLink>
          </div>
        </template>

        <template v-else-if="resetStage === 2">
          <p class="eyebrow">DEMO RESET FLOW</p>
          <h2>Check your inbox.</h2>
          <p class="muted">
            A reset code was sent to your Gmail: <strong>{{ form.resetEmail }}</strong>.
          </p>
          <p class="message">Demo code: <strong>482913</strong></p>
          <form class="form-stack" @submit.prevent="submitResetCode">
            <label class="field">
              Reset code
              <input v-model="form.resetCode" inputmode="numeric" required />
            </label>
            <label class="field">
              New password
              <input
                v-model="form.newPassword"
                type="password"
                minlength="8"
                autocomplete="new-password"
                required
              />
            </label>
            <label class="field">
              Confirm new password
              <input
                v-model="form.confirmNewPassword"
                type="password"
                autocomplete="new-password"
                required
              />
            </label>
            <p v-if="formError" class="inline-error" role="alert">{{ formError }}</p>
            <button class="primary-button" type="submit">Reset password →</button>
          </form>
        </template>

        <template v-else>
          <p class="message" role="status">{{ resetMessage }}</p>
          <RouterLink class="primary-button" :to="{ name: 'login' }" @click="backToLogin">
            Back to login →
          </RouterLink>
        </template>
      </div>
    </section>
  </main>
  <ThemeToggle floating />
</template>
