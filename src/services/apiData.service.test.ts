import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiDataProvider } from '@/services/apiData.service';
import type { Organisation, Person, Project, Quote } from '@/types';

const { apiSend } = vi.hoisted(() => ({ apiSend: vi.fn() }));

vi.mock('@/services/api.service', () => ({
  ApiRequestError: class extends Error {},
  apiGet: vi.fn(),
  apiSend,
}));
vi.mock('@/services/firebase.service', () => ({ FirebaseDataProvider: class {} }));

const provider = new ApiDataProvider();

describe('ApiDataProvider writes', () => {
  beforeEach(() => apiSend.mockReset());

  it('posts a write set as one request, and skips an empty one', async () => {
    const set = {
      touchpoints: [],
      deleteTouchpointIds: ['tp_1'],
      actions: [],
      deleteActionIds: ['a1'],
    };

    await provider.commitCrmWriteSet(set);
    await provider.commitCrmWriteSet({ ...set, deleteTouchpointIds: [], deleteActionIds: [] });

    expect(apiSend).toHaveBeenCalledTimes(1);
    expect(apiSend).toHaveBeenCalledWith('POST', '/crm/write-sets', set);
  });

  it('puts an organisation and returns the stored one', async () => {
    apiSend.mockResolvedValue({ organisation: { id: 'cl_1', name: 'Stored' } });

    const saved = await provider.updateOrganisation({ id: 'cl_1', name: 'Sent' } as Organisation);

    expect(apiSend).toHaveBeenCalledWith('PUT', '/crm/organisations/cl_1', {
      organisation: { id: 'cl_1', name: 'Sent' },
    });
    expect(saved.name).toBe('Stored');
  });

  it('puts a person with only the named fields', async () => {
    apiSend.mockResolvedValue({ person: { id: 'pp_1' } });
    const person = { id: 'pp_1', jobTitle: 'CEO' } as Person;

    await provider.updatePerson(person, ['jobTitle']);

    expect(apiSend).toHaveBeenCalledWith('PUT', '/crm/people/pp_1', {
      person,
      fields: ['jobTitle'],
    });
  });

  it('sends only the relationship fields of a project', async () => {
    apiSend.mockResolvedValue({ project: { id: 'prj_1' } });
    const project = { id: 'prj_1', status: 'Active', personIds: ['pp_1'] } as Project;

    await provider.updateProjectRelationship(project);

    const [, , body] = apiSend.mock.calls[0] as [string, string, { project: object }];
    expect(Object.keys(body.project)).not.toContain('status');
    expect(body.project).toMatchObject({ id: 'prj_1', personIds: ['pp_1'] });
  });
});

describe('ApiDataProvider settings', () => {
  beforeEach(() => apiSend.mockReset());

  it('puts a custom field option to its cf_ list and returns the stored item', async () => {
    apiSend.mockResolvedValue({ item: { id: 'o1', name: 'Stored', order: 1 } });

    const saved = await provider.saveConfigItem('cf_market', { id: 'o1', name: 'Sent', order: 1 });

    expect(apiSend).toHaveBeenCalledWith('PUT', '/settings/config-lists/cf_market/o1', {
      item: { id: 'o1', name: 'Sent', order: 1 },
    });
    expect(saved.name).toBe('Stored');
  });

  it('archives and reorders through the list address', async () => {
    apiSend.mockResolvedValue({});

    await provider.archiveConfigItem('tags', 't1', true);
    await provider.reorderConfigList('tags', ['t2', 't1']);

    expect(apiSend).toHaveBeenNthCalledWith(1, 'POST', '/settings/config-lists/tags/t1/archive', {
      archived: true,
    });
    expect(apiSend).toHaveBeenNthCalledWith(2, 'PUT', '/settings/config-lists/tags/order', {
      orderedIds: ['t2', 't1'],
    });
  });

  it('saves a custom field without its options and deletes by id', async () => {
    apiSend.mockResolvedValue({});

    await provider.saveCustomField({
      id: 'f1',
      name: 'F',
      kind: 'single',
      appliesTo: ['person'],
      order: 1,
      options: [{ id: 'o1', name: 'x', order: 1 }],
    });
    await provider.deleteCustomField('f1');

    expect(apiSend).toHaveBeenNthCalledWith(1, 'PUT', '/settings/custom-fields/f1', {
      field: { id: 'f1', name: 'F', kind: 'single', appliesTo: ['person'], order: 1 },
    });
    expect(apiSend).toHaveBeenNthCalledWith(2, 'DELETE', '/settings/custom-fields/f1');
  });

  it('approves a quote through the approve route and never writes the project itself', async () => {
    apiSend.mockResolvedValue(undefined);
    const quote = { id: 'qv_1', quoteGroupId: 'qg_1', projectId: 'prj_1' } as Quote;

    await provider.approveQuoteAndActivateProject(quote, { id: 'prj_1' } as Project);

    expect(apiSend).toHaveBeenCalledTimes(1);
    expect(apiSend).toHaveBeenCalledWith('POST', '/quotes/qv_1/approve');
  });

  it('refuses to approve a quote with no group', async () => {
    const quote = { id: 'qv_1', projectId: 'prj_1' } as Quote;

    await expect(
      provider.approveQuoteAndActivateProject(quote, { id: 'prj_1' } as Project),
    ).rejects.toThrow('missing projectId or quoteGroupId');
    expect(apiSend).not.toHaveBeenCalled();
  });
});
