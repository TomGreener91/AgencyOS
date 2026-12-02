import { ApiRequestError, apiGet } from '@/services/api.service';
import { FirebaseDataProvider } from '@/services/firebase.service';
import type { Organisation, Person } from '@/types';

const NOT_FOUND = 404;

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
}
