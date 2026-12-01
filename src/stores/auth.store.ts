import { onAuthStateChanged } from 'firebase/auth';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { auth, clearLocalCache, logOut } from '@/lib/firebase';
import { dataService } from '@/services/data.service';
import { seedEmptyEmulator } from '@/services/devSeed.service';
import type { PageAccess, Permission, PermissionAction, PermissionId, Staff } from '@/types';
import { formatDateKey } from '@/utils/date';
import { logger } from '@/utils/logger';
import { isAdminStaff, legacyPermissionId } from '@/utils/permissions';

const DEV_BOOTSTRAP_ADMIN_EMAIL = 'thomas.greener1991@gmail.com';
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

  const userRole = computed<Permission | null>(() => {
    const user = currentUser.value;
    if (!user) return null;

    const legacyId = legacyPermissionId(user);
    const assignedIds =
      user.permissionIds && user.permissionIds.length > 0
        ? user.permissionIds
        : legacyId
          ? [legacyId]
          : [];

    if (assignedIds.length === 0) return null;

    const matched = permissions.value.filter((perm) => assignedIds.includes(perm.id));
    if (matched.length === 0) return null;
    if (matched.length === 1) return matched[0];

    const merged: Permission = {
      id: 'merged',
      name: 'Combined Permissions',
      access: {},
    };

    for (const perm of matched) {
      if (!perm.access) continue;
      for (const [pageKey, accessValue] of Object.entries(perm.access)) {
        const pageId = pageKey as PermissionId;
        const access = accessValue as PageAccess | undefined;
        if (!access) continue;

        const existing = merged.access[pageId];
        if (!existing) {
          merged.access[pageId] = {
            enabled: access.enabled,
            actions: { ...access.actions },
          };
        } else {
          existing.enabled = existing.enabled || access.enabled;
          for (const [actionKey, allowed] of Object.entries(access.actions ?? {})) {
            if (allowed) {
              existing.actions[actionKey] = true;
            }
          }
        }
      }
    }

    return merged;
  });

  /**
   * Evaluates whether the active user holds view or action-level access for a module.
   */
  const hasAccess = (pageId: PermissionId, action: PermissionAction = 'view'): boolean => {
    if (!currentUser.value) return false;
    if (isAdmin.value) return true;

    const role = userRole.value;
    if (!role || !role.access) {
      return pageId === 'my_data' && action === 'view';
    }

    const pageAccess = role.access[pageId];
    if (!pageAccess || !pageAccess.enabled) return false;
    if (action === 'view') return true;
    return Boolean(pageAccess.actions?.[action]);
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

    unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      void (async () => {
        isLoading.value = true;
        authError.value = null;

        try {
          if (!firebaseUser) {
            currentUser.value = null;
            // Another tab signed out and deleted the shared cache, which terminated this tab's Firestore client.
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

          const [foundMember, roles] = await Promise.all([
            dataService.getStaffByEmail(firebaseUser.email),
            dataService.getPermissions(),
          ]);

          permissions.value = roles;
          let member = foundMember;

          if (!member && (await seedEmptyEmulator())) {
            logger.info('Seeded the empty local emulator with sample data');
            permissions.value = await dataService.getPermissions();
            member = await dataService.getStaffByEmail(firebaseUser.email);
          }

          if (!member && import.meta.env.DEV && firebaseUser.email === DEV_BOOTSTRAP_ADMIN_EMAIL) {
            const newAdmin: Staff = {
              id: firebaseUser.uid,
              fullName: firebaseUser.displayName ?? 'Admin User',
              email: firebaseUser.email,
              authUid: firebaseUser.uid,
              teamId: 't_mgmt',
              officeId: 'off_lon',
              permissionIds: ['perm_admin'],
              jobTitle: 'System Administrator',
              avatarUrl: firebaseUser.photoURL ?? undefined,
              workingDays: [1, 2, 3, 4, 5],
              leaveAllowances: [
                {
                  year: new Date().getFullYear(),
                  base: 200,
                  brought: 0,
                  sold: 0,
                  carryOver: 0,
                },
              ],
              startDate: formatDateKey(new Date()),
            };
            await dataService.addStaff(newAdmin, {
              hourlyRate: 150,
              weeklyCapacity: 40,
              targetUtilization: 0.8,
            });
            await dataService.updateUidMapping(firebaseUser.uid, newAdmin.id);
            member = newAdmin;
          }

          if (!member) {
            authError.value =
              'Access Denied: Your account is not registered as an authorized agency staff member. Please contact an administrator.';
            currentUser.value = null;
            await logOut();
            return;
          }

          if (member.archived) {
            authError.value =
              'Access Denied: Your staff account has been archived. Please contact an administrator.';
            currentUser.value = null;
            await logOut();
            return;
          }

          const leaveAllowances = await dataService.getStaffAllowances(member.id);

          if (member.authUid !== firebaseUser.uid) {
            await dataService.updateStaffProfile(member.id, { authUid: firebaseUser.uid });
            await dataService.updateUidMapping(firebaseUser.uid, member.id);
            member = { ...member, authUid: firebaseUser.uid };
          }

          currentUser.value = {
            ...member,
            leaveAllowances,
          };
          hadSignedInUser = true;
        } catch (err: unknown) {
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
   * Stops live listeners, signs out, deletes the local Firestore cache, then reloads, because the terminated client cannot be reused.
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
