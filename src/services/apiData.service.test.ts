import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiDataProvider } from '@/services/apiData.service';
import type { Organisation, Person, Project } from '@/types';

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
