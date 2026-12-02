# Firestore Data Model

The map of every collection in the AgencyOS Firestore database: what each holds, how the records link, and where new data belongs. For how the CRM reads, writes and derives its fields, see [crm-data-reference.md](crm-data-reference.md).

Keep this file current in the same commit as any change to a collection, a sub-collection or a stored field.

> **Moving to Postgres.** The CRM collections (`organisations`, `people`, `touchpoints`, `actions` and their configuration) are moving to Postgres, and the other modules follow. The target tables are in [postgres-data-model.md](postgres-data-model.md). Until each module cuts over, this file describes where its data lives today.

## Rules

- **Names match the UI.** A collection or field is named as the app shows it: `organisations`, `people`, `touchpoints`, `actions`. Commercial "client" terms (client rates, the client quote review, the `With Client` project status) are the exception.
- **Current state only.** Records hold their current levels and roles. Nothing keeps a history of them.
- **One document per setting.** A custom field holds its own options. An admin list is one sub-collection under `configurations/master`.
- **The browser never writes server-owned fields.** Cloud Functions derive the fields marked _server_ below. Saves leave them alone.
- **Activity is never read whole.** `touchpoints` and `actions` are read through paged queries, `count()` and callables. A guard test enforces this.

## Structure

```mermaid
flowchart LR
  db[(Firestore)]

  subgraph crm [CRM]
    organisations[organisations]
    people[people]
    touchpoints[touchpoints]
    actions[actions]
  end

  subgraph delivery [Projects and quotes]
    projects[projects]
    quotes[quotes]
    versions[versions]
    expenses[expenses]
    quoteTemplates[quoteTemplates]
    allocations[allocations]
    timesheets[timesheets]
  end

  subgraph team [Team and assets]
    staff[staff]
    history[history]
    leave[leave]
    leaveAllowances[leaveAllowances]
    hardware[hardware]
    uidToStaff[uid_to_staff]
  end

  subgraph settings [Settings]
    configurations[configurations]
    master[master]
    customFields[customFields]
    crmLists["touchpointTypes, relationshipLevels,<br/>importanceLevels, playbookSections,<br/>tagGroups, tags"]
    orgLists["teams, offices, regions,<br/>sectors, roles, permissions"]
  end

  backgroundJobs[backgroundJobs]

  db --> organisations & people & touchpoints & actions
  db --> projects & quoteTemplates & allocations & timesheets
  db --> staff & hardware & uidToStaff
  db --> configurations
  db --> backgroundJobs

  projects --> quotes --> versions
  projects --> expenses
  staff --> history & leave & leaveAllowances
  configurations --> master
  master --> customFields & crmLists & orgLists
```

## How records link

```mermaid
erDiagram
  ORGANISATION ||--o{ ORGANISATION : "parentId (sub-units)"
  ORGANISATION ||--o{ PERSON : "organisationId"
  ORGANISATION ||--o{ TOUCHPOINT : "organisationId"
  ORGANISATION ||--o{ PROJECT : "organisationId"
  PERSON }o--o{ TOUCHPOINT : "personIds"
  PERSON }o--o{ ACTION : "personIds"
  PERSON }o--o{ PROJECT : "personIds"
  TOUCHPOINT ||--o{ ACTION : "touchpointId"
  TOUCHPOINT }o--o{ PROJECT : "projectIds"
  PROJECT ||--o{ QUOTE_VERSION : "quotes/{group}/versions"
  PROJECT ||--o{ EXPENSE : "expenses"
  PROJECT ||--o{ ALLOCATION : "projectId"
  STAFF ||--o{ ALLOCATION : "staffId"
  STAFF ||--o{ TIMESHEET : "staffId"
  STAFF ||--o{ ACTION : "ownerId"
  STAFF }o--o{ TOUCHPOINT : "internalAttendeeIds"
  STAFF }o--o{ PERSON : "ownerId, supportingOwnerIds"
  CUSTOM_FIELD ||--o{ PERSON : "fields[fieldId]"
  CUSTOM_FIELD ||--o{ ORGANISATION : "fields[fieldId]"
```

## Collections

### CRM (moving to Postgres)

| Path                 | Type (in `src/types`) | What it holds                                                                                                                                                                                                                                                                                                                                         |
| -------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `organisations/{id}` | `Organisation`        | An organisation or one of its sub-units (`parentId` points at the parent). `name`, `relationship` (`external` or `internal`), `status`, `sectorId`, `regionId`, `ownerIds`, `tagIds`, `fields`, `links`, `relationshipLevel`, `importanceLevel`, `archived`. _Server:_ `lastTouchpointAt`, `syncAt`.                                                  |
| `people/{id}`        | `Person`              | A person we know. `fullName`, `organisationId`, `jobTitle`, contact details, `isMainContact`, `ownerId`, `supportingOwnerIds`, `cadence`, `tagIds`, `fields`, `connections`, `playbook`, `links`, `relationshipLevel`, `importanceLevel`, `archived`. _Server:_ `lastTouchpointAt`, `nextStepDueAt`, `firstTouchpointAt`, `firstMeetingAt`, `syncAt`. |
| `touchpoints/{id}`   | `Touchpoint`          | A logged contact: `date`, `typeId`, `subject`, `notes`, `organisationId`, `personIds`, `internalAttendeeIds`, `externalAttendeeNames`, `projectIds`, `tagIds`, `fields`, `links`. _Browser on save:_ `answeredFieldIds`, `multiValuedFieldIds`. _Server:_ `unitIds`, `scopeIds`, `hasOpenActions`, `fieldValueKeys`.                                  |
| `actions/{id}`       | `ActionItem`          | A next step: `text`, `dueDate`, `ownerId`, `completedAt`, `touchpointId` (optional), `organisationId`, `personIds`. _Browser on save:_ `open`, `completedOnTime`. _Server:_ `unitIds`, `scopeIds`, `touchpointSubject`.                                                                                                                               |

### Projects and quotes

| Path                                                | Type             | What it holds                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `projects/{id}`                                     | `Project`        | A project or pursuit: `name`, `organisationId`, `status` (`Lead`, `Quoting`, `With Client`, `Active`, `Closed`), dates, budget, closure details. CRM side: `personIds`, `involvedAt`, `strategicValue`, `leadStaffId`, `tagIds`, `fields`. _Server:_ `influenced`, `approvedRevenue`, `syncAt`. |
| `projects/{id}/quotes/{quoteGroupId}/versions/{id}` | `Quote`          | One version of a quote: `version`, `status`, `sections`, `items`, `percentageItems`, `expenses`, `config`. The `quotes/{quoteGroupId}` document groups the versions of one quote.                                                                                                               |
| `projects/{id}/expenses/{id}`                       | `ProjectExpense` | An actual project expense: `description`, `amount`, `date`, `category`.                                                                                                                                                                                                                         |
| `quoteTemplates/{id}`                               | `QuoteTemplate`  | A reusable quote layout: `sections`, `items`, `percentageItems`, `expenses`, `defaultContingencyPercent`.                                                                                                                                                                                       |
| `allocations/{id}`                                  | `Allocation`     | Staff time booked on a project: `projectId`, `staffId`, `hours`, `startDate`, `endDate`, `status`, `billableType`.                                                                                                                                                                              |
| `timesheets/{id}`                                   | `Timesheet`      | Hours logged: `projectId`, `staffId`, `date`, `hoursLogged`.                                                                                                                                                                                                                                    |

### Team and assets

| Path                                | Type             | What it holds                                                                                                                 |
| ----------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `staff/{id}`                        | `Staff`          | A team member: `fullName`, `email`, `jobTitle`, `teamId`, `officeId`, `lineManagerId`, `permissionIds`, `workingDays`, dates. |
| `staff/{id}/history/{id}`           | `StaffHistory`   | Rate and capacity from a date: `effectiveDate`, `hourlyRate`, `weeklyCapacity`, `targetUtilization`.                          |
| `staff/{id}/leave/{id}`             | `LeaveRequest`   | A leave request: `startDate`, `endDate`, `totalHours`, `leaveType`, `status`.                                                 |
| `staff/{id}/leaveAllowances/{year}` | `LeaveAllowance` | A year's allowance: `base`, `brought`, `sold`, `carryOver`.                                                                   |
| `hardware/{id}`                     | `HardwareItem`   | Equipment: `name`, `type`, `serialNumber`, `condition`, `officeId`, `assignedUserId`, `purchaseDate`.                         |
| `uid_to_staff/{uid}`                | none             | Maps a sign-in account (Firebase Auth UID) to a staff id: `staffId`.                                                          |

### Settings

Everything an admin manages lives under the one document `configurations/master`.

| Path                                                            | Type                                 | What it holds                                                                                                                                                                                                               |
| --------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `configurations/master`                                         | none                                 | The parent document. Its `lastUpdated` is written on seed and read by nothing.                                                                                                                                              |
| `configurations/master/customFields/{id}`                       | `CustomFieldDefinition`              | A custom field with its settings and options in one document: `name`, `kind`, `appliesTo` (`person`, `organisation`, `project`, `touchpoint`), `filterable`, `reportable`, `inheritInTree`, `order`, `archived`, `options`. |
| `configurations/master/{list}/{id}`                             | `ConfigItem`                         | A system list item: `name`, `order`, `archived`, `color`, `icon`, `description`, `attrs`. The lists are `touchpointTypes`, `relationshipLevels`, `importanceLevels`, `playbookSections`, `tagGroups` and `tags`.            |
| `configurations/master/{teams, offices, regions, sectors}/{id}` | `Team`, `Office`, `Region`, `Sector` | Organisation structure for staff and records.                                                                                                                                                                               |
| `configurations/master/roles/{id}`                              | `StaffRole`                          | A billable role with its rates: `roleName`, `band`, `hourlyRate`, `dailyRate`, `effectiveDate`.                                                                                                                             |
| `configurations/master/permissions/{id}`                        | `Permission`                         | A permission set: `name`, `access` per module and action.                                                                                                                                                                   |

CRM settings such as the inactive-after period are fixed defaults in `src/config/defaults.ts`, not stored.

### Background work

| Path                  | Type            | What it holds                                                                                                                                                                                                                                                                                                      |
| --------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `backgroundJobs/{id}` | `BackgroundJob` | Work an edit queues when it touches many records (an organisation moving, a custom field's scope changing, the Admin Rebuild), run 400 records at a time. `kind`, `subjectId`, `state`, `stage`, `cursor`, `step`, `processed`, `error`. `expireAt` is set a week after it ends, and a TTL policy then deletes it. |

## Where new data goes

| You want to store…                                 | Put it in                                                                                  |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| A new fact about a person, organisation or project | A field on that record, or an admin-defined custom field (`fields`).                       |
| Something that happened with people                | A `touchpoints` document.                                                                  |
| Something someone has committed to do              | An `actions` document.                                                                     |
| A new admin-editable list                          | A sub-collection under `configurations/master`, registered in `src/config/configLists.ts`. |
| Options for a custom field                         | The field document's `options` array.                                                      |
| A value worked out from other records              | A _server_ field kept by a Cloud Function trigger, not by the browser.                     |
| Work across many records after an edit             | A `backgroundJobs` kind with its stages in `src/utils/backgroundJobs.ts`.                  |
| History of changes                                 | Nowhere yet. Agree it first: the CRM keeps current state only.                             |

## Retired collections

These names are no longer used. The app's wipe still clears them so older data goes too.

| Name                                                                                                                                            | Replaced by                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `clients`, `stakeholders`, `engagements`                                                                                                        | `organisations`, `people`, `touchpoints`                                               |
| `crmJobs`                                                                                                                                       | `backgroundJobs`                                                                       |
| `levelHistory`                                                                                                                                  | Nothing: only current levels are kept.                                                 |
| `crmDigests`                                                                                                                                    | The `crmInsights` callable, which counts on demand.                                    |
| `configurations/master/cf_{fieldId}`                                                                                                            | The field document's `options`. Not wiped by name: delete by hand.                     |
| `opportunities`, `projectExpenses`, `leave`, `rateCard`, `rate_card`, and root `roles`, `sectors`, `regions`, `offices`, `teams`, `permissions` | Projects, `projects/{id}/expenses`, `staff/{id}/leave`, and `configurations/master/*`. |
