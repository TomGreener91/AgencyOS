// Admin routes: teams, offices, regions, sectors, roles and permission sets. Anyone on staff may read
// them; saving needs the matching admin manage action. "Delete" archives, as the app always has.
import type { Permission } from '@/types';
import type { Db } from '../../db/client';
import {
  loadOffices,
  loadRegions,
  loadRoles,
  loadSectors,
  loadTeams,
} from '../../db/records/admin';
import { loadPermissions } from '../../db/records/staff';
import * as t from '../../db/schema';
import {
  archiveRecord,
  savePermission,
  saveOffice,
  saveRegion,
  saveRole,
  saveSector,
  saveTeam,
  type ArchivableTable,
} from '../../db/writes/admin';
import { ApiError, type Access } from '../access';
import type { Route } from '../router';
import {
  officeBody,
  permissionBody,
  regionBody,
  roleBody,
  sectorBody,
  teamBody,
} from '../schemas/admin';
import type { z } from 'zod';

type Kind<Item> = {
  path: string;
  /** The key the list answers under, and the noun in a "no longer exists" message. */
  plural: string;
  noun: string;
  manage: Access;
  body: z.ZodType<{ item: Item }>;
  load: (db: Db) => Promise<Array<Item & { id: string }>>;
  save: (db: Db, item: Item) => Promise<void>;
  table: ArchivableTable;
};

/** The routes for one kind of record: list, create, replace and archive. */
const routesFor = <Item extends { id: string }>(kind: Kind<Item>): Route<{ item: Item }>[] => {
  const one = new RegExp(`^/admin/${kind.path}/([\\w-]+)$`);
  const read = async (db: Db, id: string): Promise<Item> => {
    const item = (await kind.load(db)).find((i) => i.id === id);
    if (!item) throw new ApiError(404, `That ${kind.noun} no longer exists.`);
    return item;
  };
  const upsert: Route<{ item: Item }>['run'] = async ({ db, params: [id], body }) => {
    if (id !== undefined && body.item.id !== id)
      throw new ApiError(400, 'The record does not match the address.');
    await kind.save(db, body.item);
    return { item: await read(db, body.item.id) };
  };
  return [
    {
      method: 'GET',
      pattern: new RegExp(`^/admin/${kind.path}$`),
      access: 'staff',
      run: async ({ db }) => ({ [kind.plural]: await kind.load(db) }),
    },
    {
      method: 'POST',
      pattern: new RegExp(`^/admin/${kind.path}$`),
      access: kind.manage,
      body: kind.body,
      run: upsert,
    },
    { method: 'PUT', pattern: one, access: kind.manage, body: kind.body, run: upsert },
    {
      method: 'DELETE',
      pattern: one,
      access: kind.manage,
      run: async ({ db, params: [id] }) => {
        if (!id || !(await archiveRecord(db, kind.table, id)))
          throw new ApiError(404, `That ${kind.noun} no longer exists.`);
        return undefined;
      },
    },
  ];
};

const MANAGE_LOCATIONS: Access = [['admin', 'manage_locations']];

/** The admin routes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const adminRoutes: Route<any>[] = [
  ...routesFor({
    path: 'teams',
    plural: 'teams',
    noun: 'team',
    manage: [['admin', 'manage_teams']],
    body: teamBody,
    load: loadTeams,
    save: saveTeam,
    table: t.team,
  }),
  ...routesFor({
    path: 'offices',
    plural: 'offices',
    noun: 'office',
    manage: MANAGE_LOCATIONS,
    body: officeBody,
    load: loadOffices,
    save: saveOffice,
    table: t.office,
  }),
  ...routesFor({
    path: 'regions',
    plural: 'regions',
    noun: 'region',
    manage: MANAGE_LOCATIONS,
    body: regionBody,
    load: loadRegions,
    save: saveRegion,
    table: t.region,
  }),
  ...routesFor({
    path: 'sectors',
    plural: 'sectors',
    noun: 'sector',
    manage: [['admin', 'manage_sectors']],
    body: sectorBody,
    load: loadSectors,
    save: saveSector,
    table: t.sector,
  }),
  ...routesFor({
    path: 'roles',
    plural: 'roles',
    noun: 'role',
    manage: [['admin', 'manage_roles']],
    body: roleBody,
    load: loadRoles,
    save: saveRole,
    table: t.role,
  }),
  ...routesFor<Permission>({
    path: 'permissions',
    plural: 'permissions',
    noun: 'permission set',
    manage: [['admin', 'manage_permissions']],
    body: permissionBody,
    load: loadPermissions,
    save: savePermission,
    table: t.permission,
  }),
];
