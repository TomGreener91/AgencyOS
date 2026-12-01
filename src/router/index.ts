import type { RouteRecordRaw } from 'vue-router';
import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth.store';
import type { PermissionId } from '@/types';

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean;
    standalone?: boolean;
    permission?: PermissionId;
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
    // Spike: people read from Postgres through the API. Removed when the CRM moves over.
    path: '/spike/postgres',
    name: 'postgres-spike',
    component: () => import('@/views/PostgresSpikeView.vue'),
    meta: { permission: 'crm', title: 'Postgres spike' },
  },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: () => import('@/views/DashboardView.vue'),
    meta: { permission: 'dashboard', title: 'Dashboard' },
  },
  {
    path: '/crm',
    name: 'crm',
    redirect: { name: 'crm-people' },
  },
  {
    path: '/crm/insights/:section(overview|relationships|activity|pipeline)?',
    name: 'crm-insights',
    component: () => import('@/views/crm/CrmInsightsView.vue'),
    props: true,
    meta: { permission: 'crm', navKey: 'crm', title: 'Insights' },
  },
  {
    path: '/crm/people',
    name: 'crm-people',
    component: () => import('@/views/crm/PeopleView.vue'),
    meta: { permission: 'crm', navKey: 'crm', title: 'People' },
  },
  {
    path: '/crm/people/:personId',
    name: 'crm-person',
    component: () => import('@/views/crm/PersonDetailView.vue'),
    props: true,
    meta: { permission: 'crm', navKey: 'crm', crmTab: 'crm-people', title: 'Person' },
  },
  {
    path: '/crm/organisations',
    name: 'crm-organisations',
    component: () => import('@/views/crm/OrganisationsView.vue'),
    meta: { permission: 'crm', navKey: 'crm', title: 'Organisations' },
  },
  {
    path: '/crm/organisations/:organisationId',
    name: 'organisation-detail',
    component: () => import('@/views/crm/OrganisationDetailView.vue'),
    props: true,
    meta: { permission: 'crm', navKey: 'crm', crmTab: 'crm-organisations', title: 'Organisation' },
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
    meta: { permission: 'touchpoints', navKey: 'crm', title: 'Touchpoints' },
  },
  {
    path: '/crm/actions',
    name: 'crm-actions',
    component: () => import('@/views/crm/ActionsView.vue'),
    meta: { permission: 'touchpoints', navKey: 'crm', title: 'Actions' },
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
    meta: { permission: 'projects', title: 'Projects' },
  },
  {
    path: '/projects/:projectId',
    name: 'project-detail',
    component: () => import('@/views/ProjectDetailView.vue'),
    meta: { permission: 'projects', navKey: 'projects', title: 'Project Details' },
  },
  {
    path: '/quotes/:quoteId/review',
    name: 'quote-review',
    component: () => import('@/views/ClientQuoteReviewView.vue'),
    meta: { permission: 'projects', standalone: true, title: 'Quote Review' },
  },
  {
    path: '/resources',
    name: 'resources',
    component: () => import('@/views/ResourceView.vue'),
    meta: { permission: 'resources', title: 'Resourcing' },
  },
  {
    path: '/hardware',
    name: 'hardware',
    component: () => import('@/views/HardwareView.vue'),
    meta: { permission: 'hardware', title: 'Hardware' },
  },
  {
    path: '/leave',
    name: 'leave',
    component: () => import('@/views/LeaveView.vue'),
    meta: { permission: 'leave', title: 'Leave' },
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
    const redirectTarget =
      typeof to.query.redirect === 'string' &&
      to.query.redirect.startsWith('/') &&
      !to.query.redirect.startsWith('//')
        ? to.query.redirect
        : null;
    return redirectTarget ?? { name: 'my-data' };
  }

  if (to.meta.permission && !authStore.hasAccess(to.meta.permission)) {
    return { name: 'access-denied' };
  }

  return true;
});

export default router;
