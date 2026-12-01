import { describe, expect, it } from 'vitest';
import type { Person, PersonConnection } from '@/types';
import { connectionsFor } from '@/utils/connections';

const person = (id: string, connections: PersonConnection[] = []): Person =>
  ({ id, connections }) as Person;

const people: Person[] = [
  person('p1', [
    { personId: 'boss', type: 'reports_to' },
    { personId: 'p2', type: 'works_with' },
    { personId: 'ghost', type: 'influences' },
  ]),
  person('p2', [{ personId: 'p1', type: 'works_with' }]),
  person('boss', [{ personId: 'p3', type: 'introduced_by', note: 'At the expo' }]),
  person('p3'),
];

describe('connectionsFor', () => {
  it('labels outgoing links', () =>
    expect(connectionsFor('p1', people)).toContainEqual({
      personId: 'boss',
      type: 'reports_to',
      direction: 'outgoing',
      label: 'Reports to',
    }));
  it('shows inverse labels for incoming links', () =>
    expect(connectionsFor('boss', people)).toContainEqual({
      personId: 'p1',
      type: 'reports_to',
      direction: 'incoming',
      label: 'Manages',
    }));
  it('keeps notes on links', () =>
    expect(connectionsFor('p3', people)).toContainEqual({
      personId: 'boss',
      type: 'introduced_by',
      direction: 'incoming',
      label: 'Introduced',
      note: 'At the expo',
    }));
  it('collapses mutual works_with into one entry', () =>
    expect(connectionsFor('p1', people).filter((c) => c.type === 'works_with')).toHaveLength(1));
  it('skips missing people', () =>
    expect(connectionsFor('p1', people).map((c) => c.personId)).not.toContain('ghost'));
});
