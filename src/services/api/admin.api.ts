import { apiGet, apiSend } from '@/services/api.service';
import type { Office, Permission, Region, Sector, StaffRole, Team } from '@/types';

type AdminKind = 'teams' | 'offices' | 'regions' | 'sectors' | 'roles' | 'permissions';

const address = (kind: AdminKind, id: string): string => `/admin/${kind}/${encodeURIComponent(id)}`;

const list = async <T>(kind: AdminKind): Promise<T[]> =>
  (await apiGet<Record<AdminKind, T[]>>(`/admin/${kind}`))[kind];

const save = async <T extends { id: string }>(kind: AdminKind, item: T): Promise<T> =>
  (await apiSend<{ item: T }>('PUT', address(kind, item.id), { item })).item;

const archive = async (kind: AdminKind, id: string): Promise<void> => {
  await apiSend<void>('DELETE', address(kind, id));
};

/** Lists every team, archived included. */
export const getTeams = (): Promise<Team[]> => list<Team>('teams');
/** Creates or replaces a team and returns the stored record. */
export const saveTeam = (team: Team): Promise<Team> => save('teams', team);
/** Archives a team. */
export const archiveTeam = (id: string): Promise<void> => archive('teams', id);

/** Lists every region, archived included. */
export const getRegions = (): Promise<Region[]> => list<Region>('regions');
/** Creates or replaces a region and returns the stored record. */
export const saveRegion = (region: Region): Promise<Region> => save('regions', region);
/** Archives a region. */
export const archiveRegion = (id: string): Promise<void> => archive('regions', id);

/** Lists every office, archived included. */
export const getOffices = (): Promise<Office[]> => list<Office>('offices');
/** Creates or replaces an office and returns the stored record. */
export const saveOffice = (office: Office): Promise<Office> => save('offices', office);
/** Archives an office. */
export const archiveOffice = (id: string): Promise<void> => archive('offices', id);

/** Lists every sector, archived included. */
export const getSectors = (): Promise<Sector[]> => list<Sector>('sectors');
/** Creates or replaces a sector and returns the stored record. */
export const saveSector = (sector: Sector): Promise<Sector> => save('sectors', sector);
/** Archives a sector. */
export const archiveSector = (id: string): Promise<void> => archive('sectors', id);

/** Lists every role rate card, archived included. */
export const getAllRoles = (): Promise<StaffRole[]> => list<StaffRole>('roles');
/** Creates or replaces a role rate card and returns the stored record. */
export const saveRole = (role: StaffRole): Promise<StaffRole> => save('roles', role);
/** Archives a role rate card. */
export const archiveRole = (id: string): Promise<void> => archive('roles', id);

/** Lists every permission set, archived included. */
export const getPermissionSets = (): Promise<Permission[]> => list<Permission>('permissions');
/** Creates or replaces a permission set and returns the stored record. */
export const savePermissionSet = (permission: Permission): Promise<Permission> =>
  save('permissions', permission);
/** Archives a permission set. */
export const archivePermissionSet = (id: string): Promise<void> => archive('permissions', id);
