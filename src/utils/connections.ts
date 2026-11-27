import type { Stakeholder, StakeholderConnectionType } from '@/types';

export type ConnectionView = {
  stakeholderId: string;
  type: StakeholderConnectionType;
  direction: 'outgoing' | 'incoming';
  label: string;
  note?: string;
};

export const CONNECTION_LABELS: Record<
  StakeholderConnectionType,
  { outgoing: string; incoming: string }
> = {
  reports_to: { outgoing: 'Reports to', incoming: 'Manages' },
  influences: { outgoing: 'Influences', incoming: 'Influenced by' },
  introduced_by: { outgoing: 'Introduced by', incoming: 'Introduced' },
  works_with: { outgoing: 'Works with', incoming: 'Works with' },
};

/**
 * Lists a person's connections in both directions with readable labels, collapsing mutual "works with" links.
 */
export const connectionsFor = (id: string, stakeholders: Stakeholder[]): ConnectionView[] => {
  const known = new Set(stakeholders.map((s) => s.id));
  const self = stakeholders.find((s) => s.id === id);
  const result: ConnectionView[] = [];
  const seenWorksWith = new Set<string>();

  for (const c of self?.connections ?? []) {
    if (!known.has(c.stakeholderId)) continue;
    if (c.type === 'works_with') seenWorksWith.add(c.stakeholderId);
    result.push({
      stakeholderId: c.stakeholderId,
      type: c.type,
      direction: 'outgoing',
      label: CONNECTION_LABELS[c.type].outgoing,
      ...(c.note ? { note: c.note } : {}),
    });
  }

  for (const other of stakeholders) {
    if (other.id === id) continue;
    for (const c of other.connections ?? []) {
      if (c.stakeholderId !== id) continue;
      if (c.type === 'works_with' && seenWorksWith.has(other.id)) continue;
      result.push({
        stakeholderId: other.id,
        type: c.type,
        direction: 'incoming',
        label: CONNECTION_LABELS[c.type].incoming,
        ...(c.note ? { note: c.note } : {}),
      });
    }
  }
  return result;
};
