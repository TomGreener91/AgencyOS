import type { CustomFieldDefinition, CustomFieldValues } from '../types';

/** Field shortcuts the sample data is written with, mapped onto the seeded custom fields. */
export type SeedFieldProps = {
  marketId?: string;
  archetypeId?: string;
  leadershipLevelId?: string;
};

/** The example custom fields shipped with the sample data; a workspace can rename or delete them. */
export const SEED_CUSTOM_FIELDS: CustomFieldDefinition[] = [
  {
    id: 'market',
    name: 'Market',
    kind: 'single',
    appliesTo: ['stakeholder', 'organisation', 'project'],
    filterable: true,
    showOnCards: true,
    reportable: true,
    inheritInTree: true,
    order: 1,
  },
  {
    id: 'archetype',
    name: 'Archetype',
    kind: 'single',
    appliesTo: ['stakeholder'],
    filterable: true,
    reportable: true,
    order: 2,
  },
  {
    id: 'leadership',
    name: 'Leadership level',
    kind: 'single',
    appliesTo: ['stakeholder'],
    filterable: true,
    reportable: true,
    order: 3,
  },
  {
    id: 'procurement',
    name: 'Procurement route',
    kind: 'single',
    appliesTo: ['project'],
    filterable: true,
    showOnCards: true,
    reportable: true,
    order: 4,
  },
];

/** Moves the sample data's field shortcuts into the record's custom field answers. */
export const withSeedFields = <T extends { fields?: CustomFieldValues }>(
  record: T & SeedFieldProps,
): T => {
  const { marketId, archetypeId, leadershipLevelId, ...rest } = record;
  const fields: CustomFieldValues = {
    ...(rest.fields ?? {}),
    ...(marketId ? { market: [marketId] } : {}),
    ...(archetypeId ? { archetype: [archetypeId] } : {}),
    ...(leadershipLevelId ? { leadership: [leadershipLevelId] } : {}),
  };
  return (Object.keys(fields).length ? { ...rest, fields } : rest) as T;
};
