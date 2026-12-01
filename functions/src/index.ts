// Entry point for the `crm` Functions codebase. build.mjs bundles it to lib/index.js, and every
// deployed Function is exported from here.
import {
  onDocumentWritten,
  type Change,
  type DocumentOptions,
  type DocumentSnapshot,
} from 'firebase-functions/v2/firestore';
import { onCall } from 'firebase-functions/v2/https';
import type {
  ActionItem,
  Client,
  Engagement,
  LevelHistoryEntry,
  Project,
  Stakeholder,
} from '@/types';
import type { ConfigItem } from '@/types/config';
import type { CrmJob } from '@/utils/crmJobs';
import { DATABASE_ID, REGION } from './config';
import {
  handleActionWritten,
  handleLevelHistoryWritten,
  handleProjectWritten,
  handleQuoteVersionWritten,
  handleStakeholderWritten,
  handleTouchpointTypeWritten,
  handleTouchpointWritten,
  handleUnitWritten,
} from './handlers';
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

/** Recomputes what a touchpoint write affects: scope, people, units, projects, actions, digest. */
export const onTouchpointWritten = onDocumentWritten(triggerOn('engagements/{id}'), (event) =>
  handleTouchpointWritten(event.params.id, ...states<Engagement>(event.data)),
);

/** Recomputes what an action write affects: its fields, people, touchpoints and digest row. */
export const onActionWritten = onDocumentWritten(triggerOn('actions/{id}'), (event) =>
  handleActionWritten(event.params.id, ...states<ActionItem>(event.data)),
);

/** Keeps a level history entry's digest row on its change date. */
export const onLevelHistoryWritten = onDocumentWritten(triggerOn('levelHistory/{id}'), (event) =>
  handleLevelHistoryWritten(event.params.id, ...states<LevelHistoryEntry>(event.data)),
);

/** Stamps a missed syncAt on a person and queues a restamp when they change unit. */
export const onStakeholderWritten = onDocumentWritten(triggerOn('stakeholders/{id}'), (event) =>
  handleStakeholderWritten(event.params.id, ...states<Stakeholder>(event.data), event.id),
);

/** Stamps a missed syncAt on a unit and queues a restamp when it is re-parented. */
export const onUnitWritten = onDocumentWritten(triggerOn('clients/{id}'), (event) =>
  handleUnitWritten(event.params.id, ...states<Client>(event.data), event.id),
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

/** Runs the next chunk of a CRM job each time the job advances. A failed job records its error. */
export const onCrmJobWritten = onDocumentWritten(
  // No retry: a failure is stored on the job, and retrying a bad job would fail for ever.
  { ...triggerOn('crmJobs/{id}'), retry: false, timeoutSeconds: 540 },
  (event) => handleJobWritten(event.params.id, ...states<CrmJob>(event.data)),
);

/** Serves one page of the Touchpoints list to a caller with access to the page. */
export const queryTouchpoints = onCall({ region: REGION }, (request) =>
  handleQueryTouchpoints(request.auth?.token.email, request.data),
);

/** Serves one page of the Actions list to a caller with access to the page. */
export const queryActions = onCall({ region: REGION }, (request) =>
  handleQueryActions(request.auth?.token.email, request.data),
);

/** Lets an admin queue a full rebuild of the CRM's derived fields and digests. */
export const backfillDerived = onCall({ region: REGION }, (request) =>
  startBackfill(request.auth?.token.email, new Date().toISOString()),
);
