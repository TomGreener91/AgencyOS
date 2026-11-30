import { describe, expect, it } from 'vitest';
import type { ConfigItem } from '@/types/config';
import {
  collectTagAlerts,
  visibleTagIds,
  hasDangerAlert,
  inheritedAlertSources,
  tagHoverText,
  tagsApplicableTo,
  toggleTag,
  type TagContext,
} from '@/utils/tags';

const groups: ConfigItem[] = [
  {
    id: 'risk',
    name: 'Risk',
    order: 1,
    attrs: { selection: 'single', appliesTo: ['organisation', 'stakeholder'] },
  },
  {
    id: 'markers',
    name: 'Markers',
    order: 2,
    attrs: { selection: 'multi', appliesTo: ['stakeholder'] },
  },
  { id: 'old', name: 'Old', order: 3, archived: true, attrs: { appliesTo: ['stakeholder'] } },
];

const tags: ConfigItem[] = [
  {
    id: 'restricted',
    name: 'Restricted',
    order: 1,
    parentId: 'risk',
    attrs: { alertLevel: 'warning', alertMessage: 'Approval needed' },
  },
  { id: 'nogo', name: 'No-go', order: 2, parentId: 'risk', attrs: { alertLevel: 'danger' } },
  { id: 'key', name: 'Key relationship', order: 1, parentId: 'markers', attrs: { featured: true } },
  { id: 'legacy', name: 'Legacy', order: 1, parentId: 'old' },
  { id: 'gone', name: 'Gone', order: 3, parentId: 'markers', archived: true },
];

const ctx: TagContext = {
  tags: new Map(tags.map((t) => [t.id, t])),
  groups: new Map(groups.map((g) => [g.id, g])),
};

describe('tagsApplicableTo', () => {
  it('filters by entity and archived groups', () =>
    expect(tagsApplicableTo('organisation', ctx).map((t) => t.id)).toEqual(['restricted', 'nogo']));
  it('orders by group order then tag order', () =>
    expect(tagsApplicableTo('stakeholder', ctx).map((t) => t.id)).toEqual([
      'restricted',
      'nogo',
      'key',
    ]));
  it('keeps a current tag from an archived group', () =>
    expect(tagsApplicableTo('stakeholder', ctx, ['legacy']).map((t) => t.id)).toContain('legacy'));
  it('keeps a current archived tag', () =>
    expect(tagsApplicableTo('stakeholder', ctx, ['gone']).map((t) => t.id)).toContain('gone'));
  it('defaults appliesTo to every entity when unset', () => {
    const open: TagContext = {
      tags: new Map([['t', { id: 't', name: 'T', order: 1, parentId: 'g' }]]),
      groups: new Map([['g', { id: 'g', name: 'G', order: 1 }]]),
    };
    expect(tagsApplicableTo('touchpoint', open).map((t) => t.id)).toEqual(['t']);
  });
});

describe('toggleTag', () => {
  it('replaces within a single-select group', () =>
    expect(toggleTag(['restricted', 'key'], 'nogo', ctx)).toEqual(['key', 'nogo']));
  it('adds within a multi-select group', () => expect(toggleTag([], 'key', ctx)).toEqual(['key']));
  it('removes an already selected tag', () => expect(toggleTag(['key'], 'key', ctx)).toEqual([]));
});

describe('visibleTagIds', () => {
  it('keeps every known, active tag and drops unknown ones', () =>
    expect(visibleTagIds(['restricted', 'key', 'missing'], ctx)).toEqual(['restricted', 'key']));
});

describe('collectTagAlerts', () => {
  it('orders and dedupes alerts, ignoring unknown tags', () =>
    expect(collectTagAlerts(['restricted', 'nogo', 'restricted', 'missing'], ctx)).toEqual([
      { tagId: 'nogo', tagName: 'No-go', level: 'danger', message: 'No-go' },
      { tagId: 'restricted', tagName: 'Restricted', level: 'warning', message: 'Approval needed' },
    ]));
  it('ignores tags without an alert', () => expect(collectTagAlerts(['key'], ctx)).toEqual([]));
  it('detects danger alerts', () => {
    expect(hasDangerAlert(collectTagAlerts(['nogo'], ctx))).toBe(true);
    expect(hasDangerAlert(collectTagAlerts(['restricted'], ctx))).toBe(false);
  });
});

describe('inheritedAlertSources', () => {
  const chain = [
    { name: 'Group', tagIds: ['restricted', 'key'] },
    { name: 'Division', tagIds: ['restricted', 'nogo'] },
  ];
  it('keeps alert tags only, naming the nearest unit that carries each', () =>
    expect(inheritedAlertSources(chain, [], ctx)).toEqual({
      restricted: 'Division',
      nogo: 'Division',
    }));
  it('skips tags the subject already has', () =>
    expect(inheritedAlertSources(chain, ['nogo'], ctx)).toEqual({ restricted: 'Division' }));
});

describe('tagHoverText', () => {
  const tag = (id: string): ConfigItem => ctx.tags.get(id) as ConfigItem;
  it('adds the alert message to the name', () =>
    expect(tagHoverText(tag('restricted'))).toBe('Restricted: Approval needed'));
  it('names where an inherited tag comes from', () =>
    expect(tagHoverText(tag('restricted'), 'Acme')).toBe(
      'Restricted (from Acme): Approval needed',
    ));
  it('falls back to the description, then the name alone', () => {
    expect(tagHoverText({ ...tag('key'), description: 'Senior sponsor' })).toBe(
      'Key relationship: Senior sponsor',
    );
    expect(tagHoverText(tag('nogo'))).toBe('No-go');
  });
});
