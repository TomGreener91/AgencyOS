import type { ActionItem, Touchpoint } from '../types';

/** A follow-up written inline while authoring sample data; split out into the actions collection. */
export type SeedAction = { text: string; dueDate: string; ownerId: string; completedAt?: string };

/** A sample touchpoint with its follow-ups written inline. */
export type SeedTouchpoint = Touchpoint & { actions?: SeedAction[] };

/** Anything sample data can hang follow-ups on: a touchpoint or a pursuit. */
type SeedActionSource = {
  id: string;
  organisationId: string;
  personIds?: string[];
  createdAt?: string;
  createdBy?: string;
  actions?: SeedAction[];
};

/** Strips the inline extras off a sample touchpoint so it is stored like a real one. */
export const storedTouchpoint = ({
  actions: _actions,
  ...touchpoint
}: SeedTouchpoint): Touchpoint => touchpoint;

/** Turns inline follow-ups into stand-alone actions linked to their source's unit and people. */
export const seedActionsFrom = (
  sources: SeedActionSource[],
  link: (source: SeedActionSource) => Partial<ActionItem> = () => ({}),
): ActionItem[] =>
  sources.flatMap((source) =>
    (source.actions ?? []).map((action, index) => ({
      id: `act_${source.id}_${index + 1}`,
      ...action,
      organisationId: source.organisationId,
      personIds: source.personIds ?? [],
      createdAt: source.createdAt ?? '2026-01-05T09:00:00.000Z',
      createdBy: source.createdBy ?? action.ownerId,
      ...link(source),
    })),
  );
