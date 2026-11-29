import type { ActionItem, Engagement } from '../types';

/** A follow-up written inline while authoring sample data; split out into the actions collection. */
export type SeedAction = { text: string; dueDate: string; ownerId: string; completedAt?: string };

/** A sample relationship level change, dated by the touchpoint it is written beside. */
export type SeedLevelChange = { stakeholderId: string; from?: number; to: number };

/** A sample touchpoint with its follow-ups and level changes written inline. */
export type SeedTouchpoint = Engagement & {
  actions?: SeedAction[];
  levelChanges?: SeedLevelChange[];
};

/** Anything sample data can hang follow-ups on: a touchpoint or a pursuit. */
type SeedActionSource = {
  id: string;
  clientId: string;
  stakeholderIds?: string[];
  createdAt?: string;
  createdBy?: string;
  actions?: SeedAction[];
};

/** Strips the inline extras off a sample touchpoint so it is stored like a real one. */
export const storedTouchpoint = ({
  actions: _actions,
  levelChanges: _levelChanges,
  ...engagement
}: SeedTouchpoint): Engagement => engagement;

/** Turns inline follow-ups into stand-alone actions linked to their source's unit and people. */
export const seedActionsFrom = (
  sources: SeedActionSource[],
  link: (source: SeedActionSource) => Partial<ActionItem> = () => ({}),
): ActionItem[] =>
  sources.flatMap((source) =>
    (source.actions ?? []).map((action, index) => ({
      id: `act_${source.id}_${index + 1}`,
      ...action,
      clientId: source.clientId,
      stakeholderIds: source.stakeholderIds ?? [],
      createdAt: source.createdAt ?? '2026-01-05T09:00:00.000Z',
      createdBy: source.createdBy ?? action.ownerId,
      ...link(source),
    })),
  );
