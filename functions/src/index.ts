// Entry point for the `crm` Functions codebase. build.mjs bundles it to lib/index.js, and every
// deployed Function is exported from here.
import {
  onDocumentWritten,
  type Change,
  type DocumentOptions,
  type DocumentSnapshot,
} from 'firebase-functions/v2/firestore';
import { onCall, onRequest } from 'firebase-functions/v2/https';
import type { ActionItem, Organisation, Touchpoint, Project, Person } from '@/types';
import type { ConfigItem, CustomFieldDefinition } from '@/types/config';
import type { BackgroundJob } from '@/utils/backgroundJobs';
import { DATABASE_ID, REGION } from './config';
import {
  handleActionWritten,
  handleCustomFieldWritten,
  handleProjectWritten,
  handleQuoteVersionWritten,
  handlePersonWritten,
  handleTouchpointTypeWritten,
  handleTouchpointWritten,
  handleUnitWritten,
} from './handlers';
import { handleApiRequest } from './api';
import { handleCrmInsights } from './insights';
import { handleJobWritten, startBackfill } from './jobs';
import { handleQueryActions, handleQueryTouchpoints } from './lists';

const triggerOn = <Document extends string>(document: Document): DocumentOptions<Document> => ({
  document,
  database: DATABASE_ID,
  region: REGION,
  retry: true,
});

// Document data cast to the app type. Reference documents still hold syncAt as a Timestamp.
const states = <T>(change?: Change<DocumentSnapshot>): [T | undefined, T | undefined] => [
  change?.before.data() as T | undefined,
  change?.after.data() as T | undefined,
];

/** Recomputes what a touchpoint write affects: its derived fields, people, units, projects, actions. */
export const onTouchpointWritten = onDocumentWritten(triggerOn('touchpoints/{id}'), (event) =>
  handleTouchpointWritten(event.params.id, ...states<Touchpoint>(event.data)),
);

/** Recomputes what an action write affects: its fields, people and touchpoints. */
export const onActionWritten = onDocumentWritten(triggerOn('actions/{id}'), (event) =>
  handleActionWritten(event.params.id, ...states<ActionItem>(event.data)),
);

/** Stamps a missed syncAt on a person and queues a restamp when they change unit or answers. */
export const onPersonWritten = onDocumentWritten(triggerOn('people/{id}'), (event) =>
  handlePersonWritten(event.params.id, ...states<Person>(event.data), event.id),
);

/** Stamps a missed syncAt on a unit and queues a restamp when it is re-parented or its answers change. */
export const onUnitWritten = onDocumentWritten(triggerOn('organisations/{id}'), (event) =>
  handleUnitWritten(event.params.id, ...states<Organisation>(event.data), event.id),
);

/** Stamps a missed syncAt on a project and recomputes influenced when its inputs change. */
export const onProjectWritten = onDocumentWritten(triggerOn('projects/{id}'), (event) =>
  handleProjectWritten(event.params.id, ...states<Project>(event.data)),
);

/** Recomputes a project's approved revenue when one of its quote versions is written. */
export const onQuoteVersionWritten = onDocumentWritten(
  triggerOn('projects/{projectId}/quotes/{groupId}/versions/{versionId}'),
  (event) => handleQuoteVersionWritten(event.params.projectId),
);

/** Queues a first-meeting recompute when a touchpoint type's meeting flag flips. */
export const onTouchpointTypeWritten = onDocumentWritten(
  triggerOn('configurations/master/touchpointTypes/{typeId}'),
  (event) =>
    handleTouchpointTypeWritten(event.params.typeId, ...states<ConfigItem>(event.data), event.id),
);

/** Queues a restamp of every touchpoint's answer keys when a people or organisation field changes. */
export const onCustomFieldWritten = onDocumentWritten(
  triggerOn('configurations/master/customFields/{fieldId}'),
  (event) =>
    handleCustomFieldWritten(
      event.params.fieldId,
      ...states<CustomFieldDefinition>(event.data),
      event.id,
    ),
);

/** Runs the next chunk of a background job each time the job advances. A failed job records its error. */
export const onBackgroundJobWritten = onDocumentWritten(
  // No retry: a failure is stored on the job, and retrying a bad job would fail for ever.
  { ...triggerOn('backgroundJobs/{id}'), retry: false, timeoutSeconds: 540 },
  (event) => handleJobWritten(event.params.id, ...states<BackgroundJob>(event.data)),
);

/** Serves one page of the Touchpoints list to a caller with access to the page. */
export const queryTouchpoints = onCall({ region: REGION }, (request) =>
  handleQueryTouchpoints(request.auth?.token.email, request.data),
);

/** Serves one page of the Actions list to a caller with access to the page. */
export const queryActions = onCall({ region: REGION }, (request) =>
  handleQueryActions(request.auth?.token.email, request.data),
);

/** Serves the Insights activity figures to a caller with access to the page. */
export const crmInsights = onCall({ region: REGION }, (request) =>
  handleCrmInsights(request.auth?.token.email, request.data),
);

/** Lets an admin queue a full rebuild of the CRM's derived and backfilled fields. */
export const backfillDerived = onCall({ region: REGION }, (request) =>
  startBackfill(request.auth?.token.email, new Date().toISOString()),
);

/** The Postgres-backed API (spike): each route checks the caller's sign-in and permission first. */
export const api = onRequest({ region: REGION, cors: true }, (req, res) =>
  handleApiRequest(req, res),
);
