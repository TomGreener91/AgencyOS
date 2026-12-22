<template>
  <div class="bg-background flex min-h-screen flex-col items-center justify-center p-4">
    <main
      class="motion-safe:animate-in motion-safe:zoom-in-95 w-full max-w-md space-y-8 rounded-2xl border border-slate-200 bg-white p-8 shadow-xl"
    >
      <div class="text-center">
        <img v-if="brand.icon" :src="brand.icon" alt="" class="mx-auto mb-4 h-16 w-16" />
        <div
          v-else
          class="bg-primary mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl shadow-lg shadow-blue-200"
          aria-hidden="true"
        >
          <PieChart class="h-8 w-8 text-white" />
        </div>
        <h1>{{ brand.name }}</h1>
        <p class="muted mt-2">{{ brand.tagline }}</p>
      </div>

      <div
        v-if="displayError"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ displayError }}
      </div>

      <div
        v-if="message"
        role="status"
        aria-live="polite"
        class="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800"
      >
        {{ message }}
      </div>

      <div v-if="mode === 'options'" class="space-y-4">
        <button
          v-if="googleEnabled"
          type="button"
          :disabled="loading"
          class="focus-visible:ring-primary flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white p-4 font-bold text-slate-700 transition-all hover:bg-slate-50 hover:shadow-md focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50 motion-safe:active:scale-[0.98]"
          @click="handleGoogleLogin"
        >
          <img
            src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
            alt=""
            class="h-5 w-5"
            referrerpolicy="no-referrer"
          />
          <span>{{ loading ? 'Signing in...' : 'Sign in with Google' }}</span>
        </button>

        <div v-if="googleEnabled && emailEnabled" class="relative">
          <div class="absolute inset-0 flex items-center" aria-hidden="true">
            <span class="w-full border-t border-slate-200" />
          </div>
          <div class="relative flex justify-center text-xs uppercase">
            <span class="bg-white px-2 font-medium text-slate-600">Or continue with</span>
          </div>
        </div>

        <button
          v-if="emailEnabled"
          type="button"
          :disabled="loading"
          class="focus-visible:ring-primary flex w-full items-center justify-center gap-3 rounded-xl bg-slate-900 p-4 font-bold text-white shadow-lg transition-all hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50 motion-safe:active:scale-[0.98]"
          @click="switchMode('email')"
        >
          <Mail class="h-5 w-5" aria-hidden="true" />
          <span>Email &amp; Password</span>
        </button>

        <div v-if="showDebugAccounts" class="border-t border-slate-100 pt-6">
          <div class="mb-4 flex items-center justify-center gap-2">
            <div class="h-px flex-1 bg-slate-200" aria-hidden="true" />
            <span class="text-xs font-black tracking-widest text-slate-600 uppercase">
              Debug Accounts
            </span>
            <div class="h-px flex-1 bg-slate-200" aria-hidden="true" />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <button
              v-for="account in DEBUG_ACCOUNTS"
              :key="account.email"
              type="button"
              :disabled="loading"
              class="focus-visible:ring-primary group rounded-xl border p-3 text-start transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
              :class="account.cardClass"
              @click="handleDebugLogin(account.email, account.name)"
            >
              <p
                class="mb-0.5 text-xs font-black tracking-tight uppercase"
                :class="account.roleClass"
              >
                {{ account.role }}
              </p>
              <p class="text-xs font-bold text-slate-900">{{ account.name }}</p>
            </button>
          </div>
          <p
            v-if="!usingLocalApi"
            class="mt-3 text-center text-xs font-medium text-slate-600 italic"
          >
            Note: Debug accounts are auto-created if they do not exist yet.
          </p>
          <p
            class="mt-2 text-center text-xs font-semibold"
            :class="usingEmulators || usingLocalApi ? 'text-emerald-700' : 'text-amber-700'"
          >
            {{
              usingLocalApi
                ? 'Local API: in-memory sample data, reloaded each time npm run dev:local starts. No password needed.'
                : usingEmulators
                  ? 'Local emulators: data stays on this machine. Load sample data with npm run db:seed in functions/ (the dev overlay can reseed once you are signed in).'
                  : 'Connected to the live Firebase project.'
            }}
          </p>
        </div>
      </div>

      <form v-else-if="mode === 'email'" class="space-y-4" @submit.prevent="handleEmailLogin">
        <div>
          <label :for="emailInputId" class="block">
            <span class="label-base px-1">Email Address</span>
            <span class="relative block">
              <Mail
                class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                :id="emailInputId"
                v-model="email"
                required
                type="email"
                autocomplete="email"
                placeholder="name@company.com"
                class="input-base py-3 ps-10 pe-4"
              />
            </span>
          </label>
        </div>

        <div>
          <div class="mb-1 flex items-center justify-between px-1">
            <span class="label-base mb-0">Password</span>
            <button
              type="button"
              class="text-primary hover:text-primary-hover focus-visible:ring-primary rounded text-xs font-bold focus-visible:ring-2 focus-visible:outline-none"
              @click="switchMode('forgot')"
            >
              Forgot Password?
            </button>
          </div>
          <label :for="passwordInputId" class="relative block">
            <span class="sr-only">Password</span>
            <Lock
              class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              :id="passwordInputId"
              v-model="password"
              required
              type="password"
              autocomplete="current-password"
              placeholder="••••••••"
              class="input-base py-3 ps-10 pe-4"
            />
          </label>
        </div>

        <button type="submit" :disabled="loading" class="btn-primary w-full py-3.5 shadow-lg">
          <AppLoader v-if="loading" :size="20" label="Signing in" color-class="text-white" />
          <LogIn v-else class="h-5 w-5" aria-hidden="true" />
          <span>{{ loading ? 'Signing in...' : 'Sign In' }}</span>
        </button>

        <button
          v-if="googleEnabled || showDebugAccounts"
          type="button"
          class="btn-ghost w-full"
          @click="switchMode('options')"
        >
          <ChevronLeft class="h-4 w-4" aria-hidden="true" />
          <span>Back to other options</span>
        </button>
      </form>

      <form v-else class="space-y-4" @submit.prevent="handleForgotPassword">
        <div>
          <label :for="forgotEmailInputId" class="block">
            <span class="label-base px-1">Registered Email Address</span>
            <span class="relative block">
              <Mail
                class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                :id="forgotEmailInputId"
                v-model="email"
                required
                type="email"
                autocomplete="email"
                placeholder="name@company.com"
                class="input-base py-3 ps-10 pe-4"
              />
            </span>
          </label>
        </div>

        <button type="submit" :disabled="loading" class="btn-primary w-full py-3.5 shadow-lg">
          <AppLoader v-if="loading" :size="20" label="Sending" color-class="text-white" />
          <Send v-else class="h-5 w-5" aria-hidden="true" />
          <span>{{ loading ? 'Sending...' : 'Send Reset Link' }}</span>
        </button>

        <button type="button" class="btn-ghost w-full" @click="switchMode('email')">
          <ChevronLeft class="h-4 w-4" aria-hidden="true" />
          <span>Back to login</span>
        </button>
      </form>

      <p class="text-center text-xs font-medium text-slate-600">
        Access is restricted to authorized agency staff members.
      </p>
    </main>
  </div>
</template>

<script setup lang="ts">
  import { brand } from '@/branding';
  import { updateProfile } from 'firebase/auth';
  import { ChevronLeft, Lock, LogIn, Mail, PieChart, Send } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import { readAuthProviders } from '@/lib/authProviders';
  import {
    auth,
    createUserWithEmailAndPassword,
    loginWithEmail,
    sendPasswordResetEmail,
    signInLocally,
    signInWithGoogle,
    usingEmulators,
    usingLocalApi,
  } from '@/lib/firebase';
  import { useAuthStore } from '@/stores/auth.store';
  import { useFeaturesStore } from '@/stores/features.store';
  import {
    canVisitResolvedRoute,
    parseSafeRedirect,
    resolveLandingRoute,
  } from '@/utils/landingRoute';
  import { logger } from '@/utils/logger';

  type LoginMode = 'options' | 'email' | 'forgot';

  const debugAccountPassword = import.meta.env.VITE_DEBUG_ACCOUNT_PASSWORD;
  // A deployed build shows them only for UAT, when VITE_ALLOW_DEBUG_LOGINS is "true" at build time.
  // The local API (npm run dev:local) needs no password, so it always shows them.
  const showDebugAccounts =
    usingLocalApi ||
    ((import.meta.env.DEV || import.meta.env.VITE_ALLOW_DEBUG_LOGINS === 'true') &&
      Boolean(debugAccountPassword));

  const enabledProviders = readAuthProviders(import.meta.env.VITE_AUTH_PROVIDERS);
  const googleEnabled = enabledProviders.has('google');
  const emailEnabled = enabledProviders.has('email');

  const DEBUG_ACCOUNTS = [
    {
      email: 'ron@agency.com',
      name: 'Ron Swanson',
      role: 'Admin',
      cardClass: 'border-blue-200 bg-blue-50 hover:bg-blue-100',
      roleClass: 'text-blue-700',
    },
    {
      email: 'leslie@agency.com',
      name: 'Leslie Knope',
      role: 'Manager',
      cardClass: 'border-purple-200 bg-purple-50 hover:bg-purple-100',
      roleClass: 'text-purple-700',
    },
    {
      email: 'tom@agency.com',
      name: 'Tom Haverford',
      role: 'Developer',
      cardClass: 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100',
      roleClass: 'text-emerald-700',
    },
    {
      email: 'ben@agency.com',
      name: 'Ben Wyatt',
      role: 'Staff',
      cardClass: 'border-amber-200 bg-amber-50 hover:bg-amber-100',
      roleClass: 'text-amber-700',
    },
  ];

  const route = useRoute();
  const router = useRouter();
  const authStore = useAuthStore();
  const featuresStore = useFeaturesStore();
  const { currentUser, authError } = storeToRefs(authStore);

  const emailInputId = useId();
  const passwordInputId = useId();
  const forgotEmailInputId = useId();

  const initialMode: LoginMode =
    !googleEnabled && emailEnabled && !showDebugAccounts ? 'email' : 'options';
  const mode = ref<LoginMode>(initialMode);
  const email = ref('');
  const password = ref('');
  const loading = ref(false);
  const error = ref<string | null>(null);
  const message = ref<string | null>(null);

  const displayError = computed(() => error.value ?? authError.value);

  const extractFirebaseCode = (err: unknown): string => {
    if (typeof err === 'object' && err !== null && 'code' in err) {
      return String((err as { code?: unknown }).code);
    }
    return '';
  };

  const mapAuthError = (err: unknown, context: 'login' | 'google' | 'reset'): string => {
    const code = extractFirebaseCode(err);
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please wait a moment and try again.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error while contacting the authentication service. Please check your connection.';
    }
    if (context === 'google') {
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return 'Google sign-in was cancelled before completion.';
      }
      return 'Unable to sign in with Google right now. Please try again.';
    }
    if (context === 'reset') {
      return 'Unable to send password reset instructions right now. Please try again.';
    }
    return 'Invalid email address or password.';
  };

  const switchMode = (nextMode: LoginMode): void => {
    mode.value = nextMode;
    error.value = null;
    message.value = null;
    authStore.clearAuthError();
  };

  const navigateAfterLogin = async (): Promise<void> => {
    const redirectTarget = parseSafeRedirect(route.query.redirect);
    if (
      redirectTarget &&
      canVisitResolvedRoute(
        router.resolve(redirectTarget),
        authStore.hasAccess,
        featuresStore.isEnabled,
      )
    ) {
      await router.replace(redirectTarget);
      return;
    }
    await router.replace(resolveLandingRoute());
  };

  watch(
    currentUser,
    (user) => {
      if (user) {
        void navigateAfterLogin();
      }
    },
    { immediate: true },
  );

  const handleDebugLogin = async (debugEmail: string, debugName: string): Promise<void> => {
    loading.value = true;
    error.value = null;
    authStore.clearAuthError();
    if (usingLocalApi) {
      await signInLocally(debugEmail);
      loading.value = false;
      return;
    }
    if (!showDebugAccounts || !debugAccountPassword) {
      loading.value = false;
      return;
    }
    const pass = debugAccountPassword;

    try {
      await loginWithEmail(debugEmail, pass);
    } catch (err: unknown) {
      const code = extractFirebaseCode(err);
      const notCreated = code === 'auth/user-not-found' || code === 'auth/invalid-credential';
      // Only the emulators allow sign-up from the page; a deployed project's deploy creates these accounts.
      if (notCreated && !usingEmulators) {
        logger.error('Debug account is not set up on this project:', err);
        error.value =
          'This debug account has not been created on this project. The deploy creates it when ALLOW_DEBUG_LOGINS is on.';
      } else if (notCreated) {
        try {
          const userCred = await createUserWithEmailAndPassword(auth, debugEmail, pass);
          await updateProfile(userCred.user, { displayName: debugName });
          await loginWithEmail(debugEmail, pass);
        } catch (createErr: unknown) {
          logger.error('Failed to auto-provision debug account:', createErr);
          error.value = 'Unable to sign in with debug account.';
        }
      } else {
        logger.error('Debug login failed:', err);
        error.value = mapAuthError(err, 'login');
      }
    } finally {
      loading.value = false;
    }
  };

  const handleEmailLogin = async (): Promise<void> => {
    loading.value = true;
    error.value = null;
    authStore.clearAuthError();

    try {
      await loginWithEmail(email.value.trim(), password.value);
    } catch (err: unknown) {
      logger.warn('Email sign-in rejected:', err);
      error.value = mapAuthError(err, 'login');
    } finally {
      loading.value = false;
    }
  };

  const handleGoogleLogin = async (): Promise<void> => {
    loading.value = true;
    error.value = null;
    authStore.clearAuthError();

    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      logger.warn('Google sign-in failed:', err);
      error.value = mapAuthError(err, 'google');
    } finally {
      loading.value = false;
    }
  };

  const handleForgotPassword = async (): Promise<void> => {
    loading.value = true;
    error.value = null;
    message.value = null;
    authStore.clearAuthError();

    try {
      await sendPasswordResetEmail(auth, email.value.trim());
      message.value =
        'If an account exists for that email address, password reset instructions have been sent.';
    } catch (err: unknown) {
      const code = extractFirebaseCode(err);
      if (code === 'auth/user-not-found') {
        message.value =
          'If an account exists for that email address, password reset instructions have been sent.';
      } else {
        logger.warn('Password reset error:', err);
        error.value = mapAuthError(err, 'reset');
      }
    } finally {
      loading.value = false;
    }
  };
</script>
