import { onAuthStateChanged } from 'firebase/auth';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { auth, clearLocalCache, logOut } from '@/lib/firebase';
import { ApiRequestError } from '@/services/api.service';
import { dataService } from '@/services/data.service';
import type { Permission, PermissionAction, PermissionId, Staff } from '@/types';
import { logger } from '@/utils/logger';
import { canAccess, isAdminStaff, resolveRole } from '@/utils/permissions';

const FORBIDDEN = 403;
// A frozen tab can block the IndexedDB delete; sign-out reloads after this long regardless.
const CACHE_CLEAR_TIMEOUT_MS = 3_000;

/**
 * Manages authenticated staff session state, RBAC permission merging, and Auth lifecycle sync.
 */
export const useAuthStore = defineStore('auth', () => {
  const currentUser = ref<Staff | null>(null);
  const permissions = ref<Permission[]>([]);
  const isLoading = ref(true);
  const authReady = ref(false);
  const authError = ref<string | null>(null);

  let unsubscribeAuth: (() => void) | null = null;
  let authReadyPromise: Promise<void> | null = null;
  let resolveAuthReady: (() => void) | null = null;
  let hadSignedInUser = false;
  const beforeSignOutHooks = new Set<() => void>();

  const isAdmin = computed<boolean>(() => isAdminStaff(currentUser.value));

  const userRole = computed<Permission | null>(() =>
    currentUser.value ? resolveRole(currentUser.value, permissions.value) : null,
  );

  /**
   * Evaluates whether the active user holds view or action-level access for a module.
   */
  const hasAccess = (pageId: PermissionId, action: PermissionAction = 'view'): boolean =>
    canAccess(currentUser.value, permissions.value, pageId, action);

  /**
   * Attaches the Firebase Auth state listener once and resolves readiness once initial session sync finishes.
   */
  const initAuth = (): Promise<void> => {
    if (authReadyPromise) {
      return authReadyPromise;
    }

    authReadyPromise = new Promise<void>((resolve) => {
      resolveAuthReady = resolve;
    });

    unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      void (async () => {
        isLoading.value = true;
        authError.value = null;

        try {
          if (!firebaseUser) {
            currentUser.value = null;
            // Another tab signed out and deleted the shared cache, which terminated this tab's Firestore organisation.
            if (hadSignedInUser) window.location.reload();
            return;
          }

          if (!firebaseUser.email) {
            authError.value =
              'Access Denied: Your sign-in provider did not supply a verified email address.';
            currentUser.value = null;
            await logOut();
            return;
          }

          const session = await dataService.getSession();
          permissions.value = session.permissions;
          currentUser.value = { ...session.staff, leaveAllowances: session.leaveAllowances };
          hadSignedInUser = true;
        } catch (err: unknown) {
          if (err instanceof ApiRequestError && err.status === FORBIDDEN && err.fromApi) {
            authError.value = `Access Denied: ${err.message}`;
            currentUser.value = null;
            await logOut();
            return;
          }
          logger.error('Failed to initialize authenticated session:', err);
          authError.value =
            'Unable to verify your agency profile right now. Please refresh or try again.';
          currentUser.value = null;
        } finally {
          isLoading.value = false;
          authReady.value = true;
          if (resolveAuthReady) {
            resolveAuthReady();
            resolveAuthReady = null;
          }
        }
      })();
    });

    return authReadyPromise;
  };

  /**
   * Awaits completion of the initial Firebase Auth hydration before route guards evaluate.
   */
  const waitForAuthReady = async (): Promise<void> => {
    await initAuth();
  };

  /**
   * Registers work to run before sign-out, such as stopping live listeners, without this store importing their owner.
   */
  const onBeforeSignOut = (hook: () => void): void => {
    beforeSignOutHooks.add(hook);
  };

  const runBeforeSignOutHooks = (): void => {
    for (const hook of beforeSignOutHooks) {
      try {
        hook();
      } catch (err: unknown) {
        logger.error('A before-sign-out hook failed:', err);
      }
    }
  };

  const clearLocalCacheWithinTimeout = async (): Promise<void> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<'timed-out'>((resolve) => {
      timer = setTimeout(() => resolve('timed-out'), CACHE_CLEAR_TIMEOUT_MS);
    });
    try {
      const outcome = await Promise.race([
        clearLocalCache().then(() => 'cleared' as const),
        timedOut,
      ]);
      if (outcome === 'timed-out') {
        logger.error(
          `Clearing the local Firestore cache took over ${CACHE_CLEAR_TIMEOUT_MS} ms on sign-out; reloading anyway.`,
        );
      }
    } catch (err: unknown) {
      logger.error('Failed to clear the local Firestore cache on sign-out:', err);
    } finally {
      clearTimeout(timer);
    }
  };

  /**
   * Stops live listeners, signs out, deletes the local Firestore cache, then reloads, because the terminated organisation cannot be reused.
   */
  const logout = async (): Promise<void> => {
    hadSignedInUser = false;
    runBeforeSignOutHooks();
    await logOut();
    await clearLocalCacheWithinTimeout();
    currentUser.value = null;
    authError.value = null;
    window.location.reload();
  };

  /**
   * Updates the active user's avatar URL in local store state after upload.
   */
  const updateAvatarUrl = (url: string): void => {
    if (!currentUser.value) return;
    currentUser.value = {
      ...currentUser.value,
      avatarUrl: url,
    };
  };

  /**
   * Clears any displayed authentication error banner.
   */
  const clearAuthError = (): void => {
    authError.value = null;
  };

  /**
   * Detaches the Auth listener if the store is explicitly torn down.
   */
  const disposeAuth = (): void => {
    unsubscribeAuth?.();
    unsubscribeAuth = null;
    authReadyPromise = null;
  };

  return {
    currentUser,
    permissions,
    isLoading,
    authReady,
    authError,
    isAdmin,
    userRole,
    hasAccess,
    initAuth,
    waitForAuthReady,
    onBeforeSignOut,
    logout,
    updateAvatarUrl,
    clearAuthError,
    disposeAuth,
  };
});
