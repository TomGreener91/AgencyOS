import { ApiRequestError, apiGet, apiSend } from '@/services/api.service';
import { FirebaseDataProvider } from '@/services/firebase.service';
import type { Organisation, Person, Project } from '@/types';

const NOT_FOUND = 404;

const address = (collection: string, id: string): string =>
  `/crm/${collection}/${encodeURIComponent(id)}`;

/**
 * The app's data provider while modules move to Postgres: CRM reads go through the API, and every
 * method not yet moved still uses Firestore through the base class.
 */
export class ApiDataProvider extends FirebaseDataProvider {
  /** Lists every organisation, with its last touched date, from the API. */
  override async getOrganisations(): Promise<Organisation[]> {
    return (await apiGet<{ organisations: Organisation[] }>('/crm/organisations')).organisations;
  }

  /** Reads one organisation from the API; undefined when it doesn't exist. */
  override async getOrganisationById(id: string): Promise<Organisation | undefined> {
    try {
      const path = `/crm/organisations/${encodeURIComponent(id)}`;
      return (await apiGet<{ organisation: Organisation }>(path)).organisation;
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === NOT_FOUND) return undefined;
      throw err;
    }
  }

  /** Lists people from the API: everyone, or only `ids` so a page can re-read the people a save affected. */
  override async getPeople(ids?: readonly string[]): Promise<Person[]> {
    if (ids?.length === 0) return [];
    return (await apiGet<{ people: Person[] }>('/crm/people', { ids: ids?.join(',') })).people;
  }

  /** Lists projects with `influenced` and `approvedRevenue` computed in Postgres; the Projects module keeps `getProjects`. */
  override async getCrmProjects(ids?: readonly string[]): Promise<Project[]> {
    if (ids?.length === 0) return [];
    const query = { ids: ids?.join(',') };
    return (await apiGet<{ projects: Project[] }>('/crm/projects', query)).projects;
  }

  /** Creates an organisation through the API and returns the stored record. */
  override async addOrganisation(organisation: Organisation): Promise<Organisation> {
    return this.saveOrganisation(organisation);
  }

  /** Updates an organisation through the API and returns the stored record. */
  override async updateOrganisation(organisation: Organisation): Promise<Organisation> {
    return this.saveOrganisation(organisation);
  }

  /** Creates a person through the API and returns the stored record. */
  override async savePerson(person: Person): Promise<Person> {
    return this.putPerson({ person });
  }

  /** Updates a person (or only the named fields) through the API and returns the stored record. */
  override async updatePerson(person: Person, fields?: readonly (keyof Person)[]): Promise<Person> {
    return this.putPerson({ person, fields });
  }

  /** Saves a project's relationship fields through the API and returns the stored project. */
  override async updateProjectRelationship(project: Project): Promise<Project> {
    const { id, personIds, involvedAt, strategicValue, leadStaffId, tagIds, fields } = project;
    const sent = { id, personIds, involvedAt, strategicValue, leadStaffId, tagIds, fields };
    const path = `${address('projects', id)}/relationship`;
    return (await apiSend<{ project: Project }>('PUT', path, { project: sent })).project;
  }

  private async saveOrganisation(organisation: Organisation): Promise<Organisation> {
    const path = address('organisations', organisation.id);
    return (await apiSend<{ organisation: Organisation }>('PUT', path, { organisation }))
      .organisation;
  }

  private async putPerson(body: {
    person: Person;
    fields?: readonly (keyof Person)[];
  }): Promise<Person> {
    return (await apiSend<{ person: Person }>('PUT', address('people', body.person.id), body))
      .person;
  }
}
