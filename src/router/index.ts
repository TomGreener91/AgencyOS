import type { RouteRecordRaw } from 'vue-router';
import { createRouter, createWebHistory } from 'vue-router';
import type { FeatureKey } from '@/constants/features';
import { useAuthStore } from '@/stores/auth.store';
import { useFeaturesStore } from '@/stores/features.store';
import type { PermissionId } from '@/types';
import {
  canVisitResolvedRoute,
  parseSafeRedirect,
  resolveDefaultCrmRoute,
  resolveLandingRoute,
} from '@/utils/landingRoute';

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean;
    standalone?: boolean;
    permission?: PermissionId;
    feature?: FeatureKey;
    navKey?: string;
    title?: string;
    crmTab?: string;
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: { name: 'my-data' },
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { public: true, standalone: true, title: 'Sign In' },
  },
  {
    path: '/access-denied',
    name: 'access-denied',
    component: () => import('@/views/AccessDeniedView.vue'),
    meta: { standalone: false, title: 'Access Denied' },
  },
  {
    path: '/my-data',
    name: 'my-data',
    component: () => import('@/views/MyDataView.vue'),
    meta: { permission: 'my_data', title: 'My Data' },
  },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: () => import('@/views/DashboardView.vue'),
    meta: { permission: 'dashboard', feature: 'pages.dashboard', title: 'Dashboard' },
  },
  {
    path: '/crm',
    name: 'crm',
    redirect: () =>
      resolveDefaultCrmRoute((key) => useFeaturesStore().isEnabled(key)) ?? resolveLandingRoute(),
  },
  {
    path: '/crm/insights/:section(overview|relationships|activity|actions|pipeline)?',
    name: 'crm-insights',
    component: () => import('@/views/crm/CrmInsightsView.vue'),
    props: true,
    meta: { permission: 'crm', feature: 'crm.tabs.insights', navKey: 'crm', title: 'Insights' },
  },
  {
    path: '/crm/people',
    name: 'crm-people',
    component: () => import('@/views/crm/PeopleView.vue'),
    meta: { permission: 'crm', feature: 'crm.tabs.people', navKey: 'crm', title: 'People' },
  },
  {
    path: '/crm/people/:personId',
    name: 'crm-person',
    component: () => import('@/views/crm/PersonDetailView.vue'),
    props: true,
    meta: {
      permission: 'crm',
      feature: 'crm.tabs.people',
      navKey: 'crm',
      crmTab: 'crm-people',
      title: 'Person',
    },
  },
  {
    path: '/crm/organisations',
    name: 'crm-organisations',
    component: () => import('@/views/crm/OrganisationsView.vue'),
    meta: {
      permission: 'crm',
      feature: 'crm.tabs.organisations',
      navKey: 'crm',
      title: 'Organisations',
    },
  },
  {
    path: '/crm/organisations/:organisationId',
    name: 'organisation-detail',
    component: () => import('@/views/crm/OrganisationDetailView.vue'),
    props: true,
    meta: {
      permission: 'crm',
      feature: 'crm.tabs.organisations',
      navKey: 'crm',
      crmTab: 'crm-organisations',
      title: 'Organisation',
    },
  },
  {
    path: '/crm/pipeline',
    redirect: { name: 'projects' },
  },
  {
    path: '/crm/opportunities',
    redirect: { name: 'projects' },
  },
  {
    path: '/crm/opportunities/:opportunityId',
    redirect: (to) => ({ name: 'project-detail', params: { projectId: to.params.opportunityId } }),
  },
  {
    path: '/crm/touchpoints',
    name: 'crm-touchpoints',
    component: () => import('@/views/crm/TouchpointsView.vue'),
    meta: {
      permission: 'crm',
      feature: 'crm.tabs.touchpoints',
      navKey: 'crm',
      title: 'Touchpoints',
    },
  },
  {
    path: '/crm/actions',
    name: 'crm-actions',
    component: () => import('@/views/crm/ActionsView.vue'),
    meta: { permission: 'crm', feature: 'crm.tabs.actions', navKey: 'crm', title: 'Actions' },
  },
  {
    path: '/crm/:organisationId(cl[^/]*)',
    redirect: (to) => ({
      name: 'organisation-detail',
      params: { organisationId: to.params.organisationId },
    }),
  },
  {
    path: '/engagements',
    redirect: { name: 'crm-touchpoints' },
  },
  {
    path: '/projects',
    name: 'projects',
    component: () => import('@/views/ProjectsView.vue'),
    meta: { permission: 'projects', feature: 'pages.projects', title: 'Projects' },
  },
  {
    path: '/projects/:projectId',
    name: 'project-detail',
    component: () => import('@/views/ProjectDetailView.vue'),
    meta: {
      permission: 'projects',
      feature: 'pages.projects',
      navKey: 'projects',
      title: 'Project Details',
    },
  },
  {
    path: '/quotes/:quoteId/review',
    name: 'quote-review',
    component: () => import('@/views/ClientQuoteReviewView.vue'),
    meta: {
      permission: 'projects',
      feature: 'pages.projects',
      standalone: true,
      title: 'Quote Review',
    },
  },
  {
    path: '/resources',
    name: 'resources',
    component: () => import('@/views/ResourceView.vue'),
    meta: { permission: 'resources', feature: 'pages.resources', title: 'Resourcing' },
  },
  {
    path: '/hardware',
    name: 'hardware',
    component: () => import('@/views/HardwareView.vue'),
    meta: { permission: 'hardware', feature: 'pages.hardware', title: 'Hardware' },
  },
  {
    path: '/leave',
    name: 'leave',
    component: () => import('@/views/LeaveView.vue'),
    meta: { permission: 'leave', feature: 'pages.leave', title: 'Leave' },
  },
  {
    path: '/admin',
    name: 'admin',
    component: () => import('@/views/AdminView.vue'),
    meta: { permission: 'admin', title: 'Admin' },
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: { name: 'my-data' },
  },
];

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) return savedPosition;
    return { top: 0 };
  },
});

router.beforeEach(async (to) => {
  const authStore = useAuthStore();
  const featuresStore = useFeaturesStore();
  await authStore.waitForAuthReady();

  if (!to.meta.public && !authStore.currentUser) {
    return {
      name: 'login',
      query:
        to.fullPath && to.fullPath !== '/my-data' && to.fullPath !== '/'
          ? { redirect: to.fullPath }
          : undefined,
    };
  }

  if (to.name === 'login' && authStore.currentUser) {
    const redirectTarget = parseSafeRedirect(to.query.redirect);
    if (
      redirectTarget &&
      canVisitResolvedRoute(
        router.resolve(redirectTarget),
        authStore.hasAccess,
        featuresStore.isEnabled,
      )
    ) {
      return redirectTarget;
    }
    return resolveLandingRoute();
  }

  if (to.meta.feature && !featuresStore.isEnabled(to.meta.feature)) {
    return resolveLandingRoute();
  }

  if (to.meta.permission && !authStore.hasAccess(to.meta.permission)) {
    return { name: 'access-denied' };
  }

  return true;
});

export default router;
