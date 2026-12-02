# Firestore Data Model

The map of every collection in the AgencyOS Firestore database: what each holds, how the records link, and where new data belongs. The CRM is not here: it lives in Postgres, mapped in [postgres-data-model.md](postgres-data-model.md), and [crm-data-reference.md](crm-data-reference.md) says how it is read and written.

Keep this file current in the same commit as any change to a collection, a sub-collection or a stored field.

> **Moving to Postgres.** The CRM (organisations, people, touchpoints, actions, their config lists and custom fields, and the CRM's view of projects) lives in Postgres behind the `api` Function. Firestore holds none of it that the app reads: `firestore.rules` deny the browser any read or write on `organisations`, `people`, `touchpoints`, `actions` and `backgroundJobs`. The other modules follow in later plans. This file describes what Firestore still holds.

## Rules

- **Names match the UI.** A collection or field is named as the app shows it. Commercial "client" terms (client rates, the client quote review, the `With Client` project status) are the exception.
- **Current state only.** Records hold their current levels and roles. Nothing keeps a history of them.
- **One document per setting.** An admin list is one sub-collection under `configurations/master`.
- **No CRM data in Firestore.** Add CRM data to Postgres through the API. The values the CRM works out from other records (last touchpoint, influenced, approved revenue) are computed by its Postgres reads and never stored.

## Structure

```mermaid
flowchart LR
  db[(Firestore)]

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
    orgLists["teams, offices, regions,<br/>sectors, roles, permissions"]
  end

  db --> projects & quoteTemplates & allocations & timesheets
  db --> staff & hardware & uidToStaff
  db --> configurations

  projects --> quotes --> versions
  projects --> expenses
  staff --> history & leave & leaveAllowances
  configurations --> master
  master --> orgLists
```

## How records link

```mermaid
erDiagram
  PROJECT ||--o{ QUOTE_VERSION : "quotes/{group}/versions"
  PROJECT ||--o{ EXPENSE : "expenses"
  PROJECT ||--o{ ALLOCATION : "projectId"
  PROJECT ||--o{ TIMESHEET : "projectId"
  STAFF ||--o{ ALLOCATION : "staffId"
  STAFF ||--o{ TIMESHEET : "staffId"
```

A project's `organisationId` names an organisation, which is a Postgres row.

## Collections

### CRM (moved to Postgres)

`organisations`, `people`, `touchpoints`, `actions`, the CRM config lists (`touchpointTypes`, `relationshipLevels`, `importanceLevels`, `playbookSections`, `tagGroups`, `tags`) and the custom fields are no longer read from Firestore. See [postgres-data-model.md](postgres-data-model.md) and [crm-data-reference.md](crm-data-reference.md). The `projects` documents below are still what the Projects module reads and writes. The CRM reads its own copy of each project from the Postgres `project` table, so a project created in the Projects module is not in that table until the Projects module moves.

### Projects and quotes

| Path                                                | Type             | What it holds                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `projects/{id}`                                     | `Project`        | A project or pursuit: `name`, `organisationId`, `status` (`Lead`, `Quoting`, `With Client`, `Active`, `Closed`), dates, budget, closure details. The CRM's relationship fields (`personIds`, `involvedAt`, `strategicValue`, `leadStaffId`, `tagIds`, `fields`) are saved to Postgres, so a sample-seed copy on this document is not read or updated. `influenced` and `approvedRevenue` are computed in Postgres and not stored. |
| `projects/{id}/quotes/{quoteGroupId}/versions/{id}` | `Quote`          | One version of a quote: `version`, `status`, `sections`, `items`, `percentageItems`, `expenses`, `config`. The `quotes/{quoteGroupId}` document groups the versions of one quote.                                                                                                                                                                                                                                                 |
| `projects/{id}/expenses/{id}`                       | `ProjectExpense` | An actual project expense: `description`, `amount`, `date`, `category`.                                                                                                                                                                                                                                                                                                                                                           |
| `quoteTemplates/{id}`                               | `QuoteTemplate`  | A reusable quote layout: `sections`, `items`, `percentageItems`, `expenses`, `defaultContingencyPercent`.                                                                                                                                                                                                                                                                                                                         |
| `allocations/{id}`                                  | `Allocation`     | Staff time booked on a project: `projectId`, `staffId`, `hours`, `startDate`, `endDate`, `status`, `billableType`.                                                                                                                                                                                                                                                                                                                |
| `timesheets/{id}`                                   | `Timesheet`      | Hours logged: `projectId`, `staffId`, `date`, `hoursLogged`.                                                                                                                                                                                                                                                                                                                                                                      |

### Team and assets

| Path                                | Type             | What it holds                                                                                                                                                                                            |
| ----------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `staff/{id}`                        | `Staff`          | A team member: `fullName`, `email`, `jobTitle`, `teamId`, `officeId`, `lineManagerId`, `permissionIds`, `workingDays`, dates. Saved to Postgres (`staff`, `staff_permission`); not read or written here. |
| `staff/{id}/history/{id}`           | `StaffHistory`   | Rate and capacity from a date: `effectiveDate`, `hourlyRate`, `weeklyCapacity`, `targetUtilization`. Saved to Postgres (`staff_rate`) as full rows; not read or written here.                            |
| `staff/{id}/leave/{id}`             | `LeaveRequest`   | A leave request: `startDate`, `endDate`, `totalHours`, `leaveType`, `status`.                                                                                                                            |
| `staff/{id}/leaveAllowances/{year}` | `LeaveAllowance` | A year's allowance: `base`, `brought`, `sold`, `carryOver`. Saved to Postgres (`leave_allowance`); not read or written here.                                                                             |
| `hardware/{id}`                     | `HardwareItem`   | Equipment: `name`, `type`, `serialNumber`, `condition`, `officeId`, `assignedUserId`, `purchaseDate`.                                                                                                    |
| `uid_to_staff/{uid}`                | none             | Maps a sign-in account (Firebase Auth UID) to a staff id: `staffId`. No longer written: sign-in now maps through `staff.auth_uid` in Postgres.                                                           |

### Settings

Organisation structure and permissions live under the one document `configurations/master`. The CRM's config lists and custom fields are in Postgres (`config_item`, `custom_field`, `custom_field_option`), read and saved through `/settings/...`; the sample seed still writes a copy of them to `configurations/master` that nothing reads.

| Path                                                            | Type                                 | What it holds                                                                                   |
| --------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `configurations/master`                                         | none                                 | The parent document. Its `lastUpdated` is written on seed and read by nothing.                  |
| `configurations/master/{teams, offices, regions, sectors}/{id}` | `Team`, `Office`, `Region`, `Sector` | Organisation structure for staff and records.                                                   |
| `configurations/master/roles/{id}`                              | `StaffRole`                          | A billable role with its rates: `roleName`, `band`, `hourlyRate`, `dailyRate`, `effectiveDate`. |
| `configurations/master/permissions/{id}`                        | `Permission`                         | A permission set: `name`, `access` per module and action.                                       |

CRM settings such as the inactive-after period are fixed defaults in `src/config/defaults.ts`, not stored.

## Where new data goes

| You want to store…                                 | Put it in                                                                                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| A new fact about a person, organisation or project | Postgres: a column, or an admin-defined custom field. See [postgres-data-model.md](postgres-data-model.md#where-new-data-goes). |
| Something that happened with people                | A touchpoint row in Postgres, through the API.                                                                                  |
| Something someone has committed to do              | An action row in Postgres, through the API.                                                                                     |
| A new admin-editable CRM list                      | A `list` value in Postgres `config_item`.                                                                                       |
| A value worked out from other records              | Compute it in the Postgres query that reads it. Do not store it.                                                                |
| History of changes                                 | Nowhere yet. Agree it first: the CRM keeps current state only.                                                                  |
| Anything for a module not yet moved                | Its Firestore collection above, until that module moves.                                                                        |

## Retired collections

These names are no longer used. The app's wipe still clears the pre-Postgres ones that rules do not deny, so older data goes too. Data left in the denied CRM collections and `backgroundJobs` is unreachable from the browser; clear it from the console or the emulator.

| Name                                                                                                                                            | Replaced by                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `clients`, `stakeholders`, `engagements`                                                                                                        | Postgres `organisations`, `people`, `touchpoints`                                      |
| `crmJobs`, `backgroundJobs`                                                                                                                     | Nothing: the Postgres CRM needs no background jobs.                                    |
| `levelHistory`                                                                                                                                  | Nothing: only current levels are kept.                                                 |
| `crmDigests`                                                                                                                                    | The Insights route of the `api` Function, which counts on demand.                      |
| `configurations/master/cf_{fieldId}`                                                                                                            | The field document's `options`. Not wiped by name: delete by hand.                     |
| `opportunities`, `projectExpenses`, `leave`, `rateCard`, `rate_card`, and root `roles`, `sectors`, `regions`, `offices`, `teams`, `permissions` | Projects, `projects/{id}/expenses`, `staff/{id}/leave`, and `configurations/master/*`. |
