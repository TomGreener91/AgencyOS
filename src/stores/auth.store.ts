import { brand } from '@/branding';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { logOut, onSignInChanged } from '@/lib/firebase';
import { ApiRequestError, NO_REPLY } from '@/services/api.service';
import { dataService } from '@/services/data.service';
import { useFeaturesStore } from '@/stores/features.store';
import type { Permission, PermissionAction, PermissionId, Staff } from '@/types';
import { logger } from '@/utils/logger';
import { canAccess, isAdminStaff, resolveRole } from '@/utils/permissions';

const FORBIDDEN = 403;
const FIRST_SERVER_ERROR = 500;

/** True when the API never answered or failed on its side, so trying again may work. */
const isServerUnavailable = (err: unknown): err is ApiRequestError =>
  err instanceof ApiRequestError && (err.status === NO_REPLY || err.status >= FIRST_SERVER_ERROR);

/**
 * Manages authenticated staff session state, RBAC permission merging, and Auth lifecycle sync.
 */
export const useAuthStore = defineStore('auth', () => {
  const currentUser = ref<Staff | null>(null);
  const permissions = ref<Permission[]>([]);
  const isLoading = ref(true);
  const authReady = ref(false);
  const authError = ref<string | null>(null);
  /** Set when signed in but the API did not answer or failed (status 0 or 5xx); the app offers Retry. */
  const sessionError = ref<string | null>(null);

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

  const loadSession = async (): Promise<void> => {
    const session = await dataService.getSession();
    permissions.value = session.permissions;
    useFeaturesStore().setOverrides(session.features ?? {});
    currentUser.value = { ...session.staff, leaveAllowances: session.leaveAllowances };
    sessionError.value = null;
    hadSignedInUser = true;
  };

  /**
   * Asks the API for the session again after it did not answer, keeping the Firebase sign-in.
   */
  const retrySession = async (): Promise<void> => {
    isLoading.value = true;
    try {
      await loadSession();
    } catch (err: unknown) {
      logger.warn('Retrying the session failed:', err);
      sessionError.value =
        err instanceof ApiRequestError ? err.message : `Can't reach the ${brand.name} server.`;
    } finally {
      isLoading.value = false;
    }
  };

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

    unsubscribeAuth = onSignInChanged((firebaseUser) => {
      void (async () => {
        isLoading.value = true;

        try {
          if (!firebaseUser) {
            // Keep authError: the sign-out after a refused session fires this branch and must not hide why.
            currentUser.value = null;
            sessionError.value = null;
            useFeaturesStore().setOverrides({});
            // Another tab signed out, so reload to drop this tab's signed-in state.
            if (hadSignedInUser) window.location.reload();
            return;
          }

          authError.value = null;
          sessionError.value = null;

          if (!firebaseUser.email) {
            authError.value =
              'Access Denied: Your sign-in provider did not supply a verified email address.';
            currentUser.value = null;
            await logOut();
            return;
          }

          await loadSession();
        } catch (err: unknown) {
          if (isServerUnavailable(err)) {
            logger.warn('The API did not answer the session request:', err);
            sessionError.value = err.message;
            currentUser.value = null;
            return;
          }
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
          // Drop the Firebase session too, or signing in again with the same uid never re-fires this listener.
          await logOut().catch((signOutError: unknown) => {
            logger.warn('Failed to sign out after a failed session load:', signOutError);
          });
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

  /**
   * Stops live listeners, signs out, then reloads so no signed-in state survives in the page.
   */
  const logout = async (): Promise<void> => {
    hadSignedInUser = false;
    runBeforeSignOutHooks();
    await logOut();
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
    sessionError,
    isAdmin,
    userRole,
    hasAccess,
    initAuth,
    retrySession,
    waitForAuthReady,
    onBeforeSignOut,
    logout,
    updateAvatarUrl,
    clearAuthError,
    disposeAuth,
  };
});
