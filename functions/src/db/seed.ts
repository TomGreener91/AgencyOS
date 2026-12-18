// Loads the fictional sample data (src/data/initialData.ts) into Postgres: the same records the
// app uses, reshaped into tables. Lists of ids become join-table rows.
import * as data from '@/data/initialData';
import type { CustomFieldValues } from '@/types';
import { isCustomFieldKey } from '@/utils/customFields';
import { PIPELINE_STATUSES } from '@/utils/pipeline';
import { eq } from 'drizzle-orm';
import type { Db } from './client';
import * as t from './schema';

// The app stores "none" as '' for some references and dates; Postgres needs null.
const ref = (id: string | undefined): string | null => id || null;

/** A value the table requires; sample data missing it is a bug to fix, so it fails loudly. */
const required = <T>(value: T | undefined, what: string): T => {
  if (value === undefined || value === '') throw new Error(`Sample data is missing ${what}.`);
  return value;
};

const answerRows = (records: Array<{ id: string; fields?: CustomFieldValues }>) =>
  records.flatMap((r) =>
    Object.values(r.fields ?? {}).flatMap((optionIds) =>
      optionIds.map((optionId) => ({ recordId: r.id, optionId })),
    ),
  );

const pairs = <K extends string, V extends string>(
  records: Array<{ id: string }>,
  ids: (record: never) => string[] | undefined,
  keys: [K, V],
): Array<Record<K | V, string>> =>
  records.flatMap((r) =>
    (ids(r as never) ?? []).map(
      (id) => ({ [keys[0]]: r.id, [keys[1]]: id }) as Record<K | V, string>,
    ),
  );

/** Seeding stopped because the database holds data that is not the sample data. */
export class SeedRefusedError extends Error {}

/** Options for seedSample. `replaceRealData` empties a database even when it is not sample data. */
export type SeedOptions = { replaceRealData?: boolean };

/** Empties every table, then inserts the sample data in dependency order, in one transaction. Refuses a database with staff but no sample-data marker unless `replaceRealData` is set. */
export async function seedSample(
  db: Db,
  { replaceRealData = false }: SeedOptions = {},
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  await db.transaction(async (tx) => {
    if (!replaceRealData) {
      const [hasStaff] = await tx.select({ id: t.staff.id }).from(t.staff).limit(1);
      const [isSample] = await tx.select().from(t.sampleData).limit(1);
      if (hasStaff && !isSample) {
        throw new SeedRefusedError(
          'This database holds data that is not the sample data, so seeding would delete it.',
        );
      }
    }

    const insert = async <T extends Parameters<typeof tx.insert>[0]>(
      table: T,
      rows: Array<T['$inferInsert']>,
      name: string,
    ) => {
      counts[name] = rows.length;
      for (let i = 0; i < rows.length; i += 500) {
        await tx.insert(table).values(rows.slice(i, i + 500));
      }
    };

    for (const table of [
      t.sampleData,
      t.hardware,
      t.leaveRequest,
      t.leaveAllowance,
      t.projectExpense,
      t.quoteVersion,
      t.quoteGroup,
      t.quoteTemplate,
      t.timesheet,
      t.allocation,
      t.touchpointFieldAnswer,
      t.projectFieldAnswer,
      t.organisationFieldAnswer,
      t.personFieldAnswer,
      t.actionPerson,
      t.action,
      t.touchpointTag,
      t.touchpointProject,
      t.touchpointStaff,
      t.touchpointPerson,
      t.touchpoint,
      t.projectTag,
      t.projectPerson,
      t.project,
      t.personConnection,
      t.personTag,
      t.personSector,
      t.personSupportingOwner,
      t.person,
      t.organisationTag,
      t.organisationOwner,
      t.organisation,
      t.customFieldOption,
      t.customField,
      t.appSetting,
      t.configItem,
      t.staffRate,
      t.staffPermission,
      t.permission,
      t.staff,
      t.role,
      t.team,
      t.office,
      t.region,
      t.sector,
    ]) {
      await tx.delete(table);
    }

    await insert(
      t.region,
      data.REGIONS.map((r) => ({ id: r.id, name: r.name, archived: Boolean(r.archived) })),
      'region',
    );
    await insert(
      t.sector,
      data.SECTORS.map((s) => ({ id: s.id, name: s.name, archived: Boolean(s.archived) })),
      'sector',
    );
    await insert(
      t.office,
      data.OFFICES.map((o) => ({
        id: o.id,
        name: o.name,
        regionId: o.regionId,
        archived: Boolean(o.archived),
      })),
      'office',
    );
    await insert(
      t.team,
      data.TEAMS.map((m) => ({ id: m.id, name: m.name, archived: Boolean(m.archived) })),
      'team',
    );
    await insert(
      t.role,
      data.ROLES.map((r) => ({
        id: r.id,
        roleName: r.roleName,
        band: r.band,
        rates: { hourlyRate: r.hourlyRate, dailyRate: r.dailyRate ?? null },
        effectiveDate: r.effectiveDate,
        archived: Boolean(r.archived),
      })),
      'role',
    );

    await insert(
      t.staff,
      data.STAFF.map((s) => ({
        id: s.id,
        fullName: s.fullName,
        email: s.email,
        jobTitle: s.jobTitle,
        avatarUrl: ref(s.avatarUrl),
        teamId: ref(s.teamId),
        officeId: ref(s.officeId),
        workingDays: s.workingDays ?? [],
        startDate: ref(s.startDate),
        endDate: ref(s.endDate),
        archived: Boolean(s.archived),
      })),
      'staff',
    );
    // Line managers are set once everyone exists, so a manager may appear after their reports.
    for (const s of data.STAFF) {
      if (ref(s.lineManagerId)) {
        await tx
          .update(t.staff)
          .set({ lineManagerId: s.lineManagerId })
          .where(eq(t.staff.id, s.id));
      }
    }
    await insert(
      t.leaveAllowance,
      data.STAFF.flatMap((s) => (s.leaveAllowances ?? []).map((a) => ({ staffId: s.id, ...a }))),
      'leave_allowance',
    );
    await insert(
      t.leaveRequest,
      data.LEAVE_REQUESTS.map((l) => ({ ...l })),
      'leave_request',
    );
    await insert(
      t.hardware,
      data.HARDWARE.map((h) => ({
        id: h.id,
        name: h.name,
        type: h.type,
        serialNumber: ref(h.serialNumber),
        condition: h.condition,
        officeId: h.officeId,
        assignedTo: ref(h.assignedUserId),
        purchaseDate: ref(h.purchaseDate),
        archived: Boolean(h.archived),
      })),
      'hardware',
    );
    await insert(
      t.permission,
      data.PERMISSIONS.map((p) => ({
        id: p.id,
        name: p.name,
        access: p.access,
        archived: Boolean(p.archived),
      })),
      'permission',
    );
    await insert(
      t.staffPermission,
      pairs(data.STAFF, (s: (typeof data.STAFF)[number]) => s.permissionIds, [
        'staffId',
        'permissionId',
      ]),
      'staff_permission',
    );
    await insert(
      t.staffRate,
      data.STAFF_HISTORY.map((h) => ({
        id: h.id,
        staffId: h.staffId,
        effectiveDate: h.effectiveDate,
        hourlyRate: required(h.hourlyRate, `${h.id} hourlyRate`),
        weeklyCapacity: required(h.weeklyCapacity, `${h.id} weeklyCapacity`),
        targetUtilization: h.targetUtilization,
      })),
      'staff_rate',
    );
    const configRows = Object.entries(data.CONFIG_LISTS)
      .filter(([list]) => !isCustomFieldKey(list))
      .flatMap(([list, items]) =>
        (items ?? []).map((i) => ({
          id: i.id,
          list,
          name: i.name,
          order: i.order ?? 0,
          color: i.color,
          icon: i.icon,
          description: i.description,
          parentId: ref(i.parentId),
          attrs: i.attrs ?? {},
          archived: Boolean(i.archived),
        })),
      );
    await insert(t.configItem, configRows, 'config_item');
    await insert(
      t.customField,
      data.CUSTOM_FIELDS.map(({ options: _options, ...f }) => ({
        ...f,
        required: Boolean(f.required),
        filterable: Boolean(f.filterable),
        showOnCards: Boolean(f.showOnCards),
        reportable: Boolean(f.reportable),
        inheritInTree: Boolean(f.inheritInTree),
        archived: Boolean(f.archived),
      })),
      'custom_field',
    );
    await insert(
      t.customFieldOption,
      data.CUSTOM_FIELDS.flatMap((f) =>
        (f.options ?? []).map((o) => ({
          id: o.id,
          fieldId: f.id,
          name: o.name,
          order: o.order ?? 0,
          color: o.color,
          icon: o.icon,
          description: o.description,
          shortCode: typeof o.attrs?.shortCode === 'string' ? o.attrs.shortCode : undefined,
          archived: Boolean(o.archived),
        })),
      ),
      'custom_field_option',
    );

    await insert(
      t.organisation,
      data.ORGANISATIONS.map((o) => ({
        id: o.id,
        name: o.name,
        parentId: ref(o.parentId),
        relationship: o.relationship ?? 'external',
        status: o.status,
        sectorId: ref(o.sectorId),
        regionId: ref(o.regionId),
        contactEmail: o.contactEmail,
        phone: o.phone,
        website: o.website,
        headquarters: o.headquarters,
        relationshipLevel: o.relationshipLevel,
        importanceLevel: o.importanceLevel,
        links: o.links ?? [],
        archived: Boolean(o.archived),
        createdAt: o.createdAt,
        updatedAt: o.updatedAt ?? o.createdAt,
      })),
      'organisation',
    );
    await insert(
      t.organisationOwner,
      pairs(data.ORGANISATIONS, (o: (typeof data.ORGANISATIONS)[number]) => o.ownerIds, [
        'organisationId',
        'staffId',
      ]),
      'organisation_owner',
    );
    await insert(
      t.organisationTag,
      pairs(data.ORGANISATIONS, (o: (typeof data.ORGANISATIONS)[number]) => o.tagIds, [
        'organisationId',
        'tagId',
      ]),
      'organisation_tag',
    );
    await insert(
      t.organisationFieldAnswer,
      answerRows(data.ORGANISATIONS),
      'organisation_field_answer',
    );

    await insert(
      t.person,
      data.PEOPLE.map((p) => ({
        id: p.id,
        fullName: p.fullName,
        organisationId: p.organisationId,
        isMainContact: p.isMainContact,
        jobTitle: p.jobTitle,
        email: p.email,
        phone: p.phone,
        profileUrl: p.profileUrl,
        regionId: ref(p.regionId),
        ownerId: ref(p.ownerId),
        cadence: p.cadence,
        relationshipLevel: p.relationshipLevel,
        importanceLevel: p.importanceLevel,
        playbook: p.playbook ?? {},
        links: p.links ?? [],
        archived: Boolean(p.archived),
        createdBy: ref(p.createdBy),
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })),
      'person',
    );
    type Person = (typeof data.PEOPLE)[number];
    await insert(
      t.personSupportingOwner,
      pairs(data.PEOPLE, (p: Person) => p.supportingOwnerIds, ['personId', 'staffId']),
      'person_supporting_owner',
    );
    await insert(
      t.personSector,
      pairs(data.PEOPLE, (p: Person) => p.sectorIds, ['personId', 'sectorId']),
      'person_sector',
    );
    await insert(
      t.personTag,
      pairs(data.PEOPLE, (p: Person) => p.tagIds, ['personId', 'tagId']),
      'person_tag',
    );
    await insert(
      t.personConnection,
      data.PEOPLE.flatMap((p) =>
        (p.connections ?? []).map((c) => ({
          personId: p.id,
          otherId: c.personId,
          type: c.type,
          note: c.note,
        })),
      ),
      'person_connection',
    );
    await insert(t.personFieldAnswer, answerRows(data.PEOPLE), 'person_field_answer');

    await insert(
      t.project,
      data.PROJECTS.map((p) => ({
        id: p.id,
        organisationId: p.organisationId,
        name: p.name,
        description: p.description,
        status: p.status,
        startDate: ref(p.startDate),
        dueDate: ref(p.dueDate),
        estimatedBudgetValue: p.estimatedBudgetValue,
        defaultUpliftMultiplier: p.defaultUpliftMultiplier,
        isExternal: Boolean(p.isExternal),
        color: ref(p.color),
        briefingNotes: ref(p.briefingNotes),
        closeoutNotes: ref(p.closeoutNotes),
        decidedAt: PIPELINE_STATUSES.includes(p.status) ? null : (p.createdAt ?? null),
        strategicValue: ref(p.strategicValue),
        leadStaffId: ref(p.leadStaffId),
        closureType: p.closureType ?? null,
        closureReason: ref(p.closureReason),
        createdAt: p.createdAt,
      })),
      'project',
    );
    await insert(
      t.projectPerson,
      pairs(data.PROJECTS, (p: (typeof data.PROJECTS)[number]) => p.personIds, [
        'projectId',
        'personId',
      ]),
      'project_person',
    );
    await insert(
      t.projectTag,
      pairs(data.PROJECTS, (p: (typeof data.PROJECTS)[number]) => p.tagIds, ['projectId', 'tagId']),
      'project_tag',
    );
    await insert(t.projectFieldAnswer, answerRows(data.PROJECTS), 'project_field_answer');
    await insert(
      t.projectExpense,
      data.PROJECT_EXPENSES.map((e) => ({ ...e })),
      'project_expense',
    );

    const quoteGroups = new Map(data.QUOTES.map((q) => [q.quoteGroupId, q.projectId]));
    await insert(
      t.quoteGroup,
      [...quoteGroups].map(([id, projectId]) => ({ id, projectId })),
      'quote_group',
    );
    await insert(
      t.quoteVersion,
      data.QUOTES.map((q) => ({
        id: q.id,
        groupId: q.quoteGroupId,
        version: q.version,
        status: q.status,
        description: q.description,
        dateCreated: q.dateCreated,
        externalLevyPercent: q.externalLevyPercent,
        content: {
          sections: q.sections ?? [],
          items: q.items,
          percentageItems: q.percentageItems,
          expenses: q.expenses,
          config: q.config,
        },
      })),
      'quote_version',
    );
    await insert(
      t.quoteTemplate,
      data.QUOTE_TEMPLATES.map((q) => ({
        id: q.id,
        name: q.name,
        description: q.description,
        content: {
          sections: q.sections,
          items: q.items,
          percentageItems: q.percentageItems,
          expenses: q.expenses,
        },
        defaultContingencyPercent: q.defaultContingencyPercent,
      })),
      'quote_template',
    );

    await insert(
      t.touchpoint,
      data.TOUCHPOINTS.map((e) => ({
        id: e.id,
        date: e.date,
        typeId: ref(e.typeId),
        subject: e.subject,
        notes: e.notes ?? '',
        organisationId: e.organisationId,
        externalAttendeeNames: e.externalAttendeeNames ?? [],
        links: e.links ?? [],
        alertAcknowledged: Boolean(e.alertAcknowledged),
        createdBy: ref(e.createdBy),
        createdAt: e.createdAt,
        updatedAt: e.updatedAt ?? e.createdAt,
      })),
      'touchpoint',
    );
    type Tp = (typeof data.TOUCHPOINTS)[number];
    await insert(
      t.touchpointPerson,
      pairs(data.TOUCHPOINTS, (e: Tp) => e.personIds, ['touchpointId', 'personId']),
      'touchpoint_person',
    );
    await insert(
      t.touchpointStaff,
      pairs(data.TOUCHPOINTS, (e: Tp) => e.internalAttendeeIds, ['touchpointId', 'staffId']),
      'touchpoint_staff',
    );
    await insert(
      t.touchpointProject,
      data.TOUCHPOINTS.flatMap((e) => {
        const ids = new Set([...(e.projectIds ?? []), ...(e.shownProjectIds ?? [])]);
        return [...ids].map((projectId) => ({
          touchpointId: e.id,
          projectId,
          discussed: (e.projectIds ?? []).includes(projectId),
          shown: (e.shownProjectIds ?? []).includes(projectId),
        }));
      }),
      'touchpoint_project',
    );
    await insert(
      t.touchpointTag,
      pairs(data.TOUCHPOINTS, (e: Tp) => e.tagIds, ['touchpointId', 'tagId']),
      'touchpoint_tag',
    );
    await insert(t.touchpointFieldAnswer, answerRows(data.TOUCHPOINTS), 'touchpoint_field_answer');

    await insert(
      t.action,
      data.ACTIONS.map((a) => ({
        id: a.id,
        text: a.text,
        dueDate: a.dueDate,
        ownerId: a.ownerId,
        completedAt: ref(a.completedAt),
        touchpointId: ref(a.touchpointId),
        organisationId: required(a.organisationId, `${a.id} organisationId`),
        createdBy: ref(a.createdBy),
        createdAt: a.createdAt,
        updatedAt: a.updatedAt ?? a.createdAt,
      })),
      'action',
    );
    await insert(
      t.actionPerson,
      pairs(data.ACTIONS, (a: (typeof data.ACTIONS)[number]) => a.personIds, [
        'actionId',
        'personId',
      ]),
      'action_person',
    );

    await insert(
      t.allocation,
      data.ALLOCATIONS.map((a) => ({
        id: a.id,
        projectId: ref(a.projectId),
        staffId: a.staffId,
        hours: a.hours,
        startDate: a.startDate,
        endDate: a.endDate,
        status: a.status,
        billableType: a.billableType,
        notes: a.notes,
      })),
      'allocation',
    );
    await insert(
      t.timesheet,
      data.TIMESHEETS.map((s) => ({
        id: s.id,
        projectId: s.projectId,
        staffId: s.staffId,
        date: s.date,
        hoursLogged: s.hoursLogged,
      })),
      'timesheet',
    );

    await tx.insert(t.sampleData).values({});
  });
  return counts;
}
