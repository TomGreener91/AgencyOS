# API Reference

Every route of the `api` Firebase Function except the CRM and settings routes, which are in [crm-data-reference.md](crm-data-reference.md#routes-and-access). The tables behind them are in [postgres-data-model.md](postgres-data-model.md).

This file describes the routes as built. Update it in the same commit as any change to a route, its body or the access it needs. Routes live in [`functions/src/api/routes/`](../functions/src/api/routes/), request schemas in [`functions/src/api/schemas/`](../functions/src/api/schemas/), and the browser's callers in [`src/services/api/`](../src/services/api/).

## Conventions

- **Auth.** Every request carries `Authorization: Bearer <Firebase ID token>`. The API finds the caller's `staff` row (by `auth_uid`; by email only while that row has no `auth_uid` yet, which the first sign-in then sets) and loads their permission sets. An email match on a row already bound to a different sign-in id is a 403, as is any archived staff member on every route. Email verification is not required, as admin-provisioned email and password accounts are unverified. That makes the email match safe only while public sign-up is off on the Firebase project, so every account is made by an admin or comes through Google ([deploying.md](deploying.md)). A caller passes when they hold **any one** of the route's `[page, action]` pairs, checked with `canAccess` ([`utils/permissions.ts`](../src/utils/permissions.ts)); an admin passes every pair. `staff` in the Access column means any signed-in staff member.
- **Bodies.** JSON, validated with Zod. Unknown keys are stripped, so a derived field a client still sends never reaches the database. A body whose id differs from the path id is a 400.
- **Answers.** 200 with JSON, or 204 when the route answers nothing. Errors are `{ error }` with a message the app shows in a toast: 400 bad body or query, 401 no or bad token, 403 not allowed, 404 no such route or record, 409 a foreign-key (23503) or unique (23505) breach in Postgres, 500 anything else.
- **Delete archives.** `DELETE` on an admin record or a staff member sets `archived`; it never removes the row, as the Firestore app did. The exceptions are `DELETE /leave/requests/:id`, `/allocations/:id` and `/projects/:id/expenses/:expenseId`, which remove the row.
- **Writes are transactions.** A save that touches several tables runs in one transaction.

## Session

| Route     | Access  | Body | Answer                                                                                                                                                               |
| --------- | ------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /me` | `staff` | none | `{ staff, permissions, leaveAllowances }`: the caller's record, every permission set and their leave allowances. A caller with no staff row is a 403 with a message. |

## Admin

One group per kind: `teams`, `offices`, `regions`, `sectors`, `roles` and `permissions`. Reading is open to any staff member, since the whole app shows these lists.

| Route                      | Access                          | Body                 | Answer                   |
| -------------------------- | ------------------------------- | -------------------- | ------------------------ |
| `GET /admin/<kind>`        | `staff`                         | none                 | `{ <kind>: [...] }`      |
| `POST /admin/<kind>`       | the kind's manage action, below | `{ item }`           | `{ item }`               |
| `PUT /admin/<kind>/:id`    | same                            | `{ item }` (same id) | `{ item }`               |
| `DELETE /admin/<kind>/:id` | same                            | none                 | 204; archives the record |

| Kind          | Item                                                                            | Manage access                |
| ------------- | ------------------------------------------------------------------------------- | ---------------------------- |
| `teams`       | `{ id, name, archived? }`                                                       | `admin` `manage_teams`       |
| `offices`     | `{ id, name, regionId, archived? }`                                             | `admin` `manage_locations`   |
| `regions`     | `{ id, name, archived? }`                                                       | `admin` `manage_locations`   |
| `sectors`     | `{ id, name, archived? }`                                                       | `admin` `manage_sectors`     |
| `roles`       | `{ id, roleName, band, hourlyRate, dailyRate?, effectiveDate, archived? }`      | `admin` `manage_roles`       |
| `permissions` | `{ id, name, access, archived? }`; `access` is `{ page: { enabled, actions } }` | `admin` `manage_permissions` |

Archiving a record is not blocked when other records still use it. A save that points at a record that is gone is a 409.

## Staff

| Route                             | Access                                              | Body                                                                                             | Answer                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /staff`                      | `staff`                                             | none                                                                                             | `{ staff: [...] }`                                                                                                                                                                                                                                                                                                                                                  |
| `GET /staff/rates`                | `staff`                                             | none; query `staffId?`                                                                           | `{ rates: [...] }`, the rate history                                                                                                                                                                                                                                                                                                                                |
| `GET /staff/allowances`           | `staff`                                             | none; query `staffId?`                                                                           | `{ allowances: [...] }`                                                                                                                                                                                                                                                                                                                                             |
| `POST /staff`                     | `admin` `manage_staff`                              | `{ staff, config: { hourlyRate, weeklyCapacity, targetUtilization }, effectiveDate, password? }` | `{ staff, signIn? }`; adds the first `staff_rate` row. With `password` (8+ characters) it then creates the Firebase Auth sign-in with the Admin SDK and sets `auth_uid`: `signIn` is `{ status: 'created' }`, `{ status: 'exists' }` (an account already has the email; the first sign-in links it) or `{ status: 'failed', message }` (the profile is still saved) |
| `PUT /staff/:id`                  | `admin` `manage_staff`                              | same, with `staff.id` equal to `:id`                                                             | `{ staff }`; adds a `staff_rate` row from `effectiveDate` when the rate or capacity changed                                                                                                                                                                                                                                                                         |
| `PUT /staff/:id/allowances/:year` | `leave` `manage_allowances`, `admin` `manage_staff` | `{ allowance: { year, base, brought, sold, carryOver } }`                                        | 204                                                                                                                                                                                                                                                                                                                                                                 |
| `PUT /staff/:id/avatar`           | `my_data` `edit_avatar`, `admin` `manage_staff`     | `{ avatarUrl }`                                                                                  | 204; the caller may change only their own photo unless they hold `admin` `manage_staff` (else 403)                                                                                                                                                                                                                                                                  |
| `PUT /staff/:id/team`             | `admin` `manage_teams`, `admin` `manage_staff`      | `{ teamId }`; empty means no team                                                                | 204                                                                                                                                                                                                                                                                                                                                                                 |
| `DELETE /staff/:id`               | `admin` `manage_staff`                              | none                                                                                             | 204; archives the staff member                                                                                                                                                                                                                                                                                                                                      |

`/staff/rates` and `/staff/allowances` are matched before `/staff/:id`, so `rates` and `allowances` are never read as ids.

## Leave and hardware

Reading leave or hardware for the caller's own `staffId` is also open to anyone with `my_data` `view` (the My Data page). Reading anyone else's leave, or everyone's (no `staffId`), needs a team or organisation action: `view_reports`, `approve_reports`, `view_department`, `view_everyone`, `approve_everyone` or `manage_allowances`. Own-leave actions are not enough, because sick leave is health data. Reading other people's hardware needs `hardware` `view`.

| Route                        | Access                                                                                                                | Body                                                                                                         | Answer                 |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------- |
| `GET /leave/requests`        | any `leave` action for the caller's own, or `my_data` `view`; a team or organisation action (above) for anyone else's | none; query `staffId?`                                                                                       | `{ requests: [...] }`  |
| `POST /leave/requests`       | `leave` `request_own`, `edit_own`, `approve_reports`, `approve_everyone`, then the row rules below                    | `{ request: { id, staffId, startDate, endDate, totalHours, leaveType, status } }`                            | `{ request }`          |
| `PUT /leave/requests/:id`    | same                                                                                                                  | same, with `request.id` equal to `:id`                                                                       | `{ request }`          |
| `DELETE /leave/requests/:id` | same                                                                                                                  | none                                                                                                         | 204; removes the row   |
| `GET /hardware`              | `hardware` `view`, or `my_data` `view` for the caller's own                                                           | none; query `staffId?` (items assigned to that member)                                                       | `{ hardware: [...] }`  |
| `POST /hardware`             | `hardware` `manage_inventory`                                                                                         | `{ item: { id, name, serialNumber, type, officeId, assignedUserId?, purchaseDate?, condition, archived? } }` | `{ item }`             |
| `PUT /hardware/:id`          | `hardware` `manage_inventory`, `allocate`, `checkout`, `checkin`, then the row rules below                            | same, with `item.id` equal to `:id`                                                                          | `{ item }`             |
| `DELETE /hardware/:id`       | `hardware` `manage_inventory`                                                                                         | none                                                                                                         | 204; archives the item |

The API decides whose leave and hardware a caller may change, with the same rules as the Leave and Hardware pages (`src/utils/leaveRules.ts`, `functions/src/api/peopleOpsRules.ts`). Admins pass every rule except reviewing their own request.

- **Create leave.** Without `approve_everyone`, a caller needs `request_own` and may only create their own request as `Pending` (403). An id that already belongs to another staff member is a 409; an id of the caller's own that they may no longer change is a 403.
- **Change leave.** `staffId` never changes (409). Changing `status` is a review: the stored request must be `Pending` and not the caller's own, and the caller needs `approve_everyone`, or `approve_reports` as the requester's line manager. Changing dates, hours or type, or withdrawing, needs `edit_own` on the caller's own `Pending` request. A reviewer cannot change the dates while approving. Otherwise 403.
- **Hardware.** Without `manage_inventory`, a `PUT` may only check an item out or in: `checkout` assigns an available, unarchived item to the caller, `checkin` returns the caller's own item (its office may change), and `allocate` does either for anyone. Any other change is a 403.

`leaveType` is `Annual`, `Sick`, `Compassionate`, `Bank Holiday` or `Unpaid`; `status` is `Pending`, `Approved` or `Rejected`. Hardware `type` is `Laptop`, `Phone`, `Tablet`, `Monitor`, `Accessory` or `Other`; `condition` is `New`, `Good`, `Fair`, `Poor` or `Broken`.

## Projects

The CRM's relationship fields are saved by `PUT /crm/projects/:id/relationship`, so a save here leaves them alone after the project is created.

| Route                                      | Access                                                                                    | Body                                                                                | Answer                                                                  |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `GET /projects`                            | `projects` `view`, `crm` `view`, `resources` `view`, `dashboard` `view`, `my_data` `view` | none; query `organisationId?`                                                       | `{ projects: [...] }`, with computed `influenced` and `approvedRevenue` |
| `GET /projects/:id`                        | same                                                                                      | none                                                                                | `{ project }`                                                           |
| `POST /projects`                           | `projects` `create_project`, `edit_project`                                               | `{ project }`: delivery fields, and the relationship fields (stored on create only) | `{ project }`                                                           |
| `PUT /projects/:id`                        | same                                                                                      | `{ project }` with `project.id` equal to `:id`                                      | `{ project }`                                                           |
| `PUT /projects/:id/status`                 | same                                                                                      | `{ status }`: `Lead`, `Quoting`, `With Client`, `Active` or `Closed`                | `{ project }`                                                           |
| `PUT /projects/:id/notes`                  | `projects` `edit_project`, `create_quote`                                                 | `{ kind: 'briefing' \| 'closeout', notes }`                                         | `{ project }`                                                           |
| `GET /projects/:id/expenses`               | `projects` `view_financials`, `view`                                                      | none                                                                                | `{ expenses: [...] }`, in id order                                      |
| `POST /projects/:id/expenses`              | `projects` `edit_project`, `create_quote`                                                 | `{ expense: { id, projectId, description, amount, date, category } }`               | 204; saves or replaces the expense; an id on another project is a 409   |
| `DELETE /projects/:id/expenses/:expenseId` | same                                                                                      | none                                                                                | 204; removes the row                                                    |

Expense `category` is `Software`, `Travel`, `Equipment`, `External` or `Other`. The project's `createdAt`, `startDate` and `dueDate` are optional or empty; an empty date is stored as null.

## Quotes

| Route                      | Access                                     | Body                                                                                  | Answer                                                                                                                 |
| -------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `GET /quotes`              | `projects` `view`                          | none; query `projectId?`                                                              | `{ quotes: [...] }`                                                                                                    |
| `GET /quotes/:id`          | same                                       | none                                                                                  | `{ quote }`                                                                                                            |
| `POST /quotes`             | `projects` `create_quote`, `approve_quote` | `{ quote }`: one version with its group and project; lines are stored as one snapshot | `{ quote }`; a group of another project, or a version id of another group, is a 409                                    |
| `PUT /quotes/:id`          | same                                       | `{ quote }` with `quote.id` equal to `:id`                                            | `{ quote }`                                                                                                            |
| `POST /quotes/:id/approve` | `projects` `approve_quote`                 | none                                                                                  | 204; approves the version and, in the same transaction, moves a `Lead`, `Quoting` or `With Client` project to `Active` |
| `GET /quote-templates`     | `projects` `view`                          | none                                                                                  | `{ quoteTemplates: [...] }`                                                                                            |

`quote.status` is `Draft`, `Sent`, `Approved` or `Rejected`. Saving content needs `create_quote` or `approve_quote`, but changing a stored quote's status, or creating one as `Approved`, on `POST` or `PUT` needs `approve_quote`; `create_quote` alone is a 403. `view_financials` reads expenses but never writes them. Quote templates are read only through the API; the seed writes them.

## Resourcing and timesheets

Several modules read allocations (the dashboard, Resourcing, Projects and My Data), so reading is open to any staff member.

| Route                     | Access                                     | Body                                                                                                  | Answer                   |
| ------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------ |
| `GET /allocations`        | `staff`                                    | none; query `projectId?`, `staffId?`                                                                  | `{ allocations: [...] }` |
| `POST /allocations`       | `resources` `manage_allocations`, `manage` | `{ allocation: { id, projectId, staffId, hours, startDate, endDate, status, billableType, notes? } }` | `{ allocation }`         |
| `PUT /allocations/:id`    | same                                       | same, with `allocation.id` equal to `:id`                                                             | `{ allocation }`         |
| `DELETE /allocations/:id` | same                                       | none                                                                                                  | 204; removes the row     |
| `GET /timesheets`         | `staff`                                    | none                                                                                                  | `{ timesheets: [...] }`  |

`projectId` is empty for an internal booking. `status` is `Provisional` or `Confirmed`; `billableType` is `Productive` or `Investment`. Timesheets have no write route: the seed fills them.

## Development

| Route            | Access                                                                                                                               | Body | Answer                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---- | ------------------------------------------------------------------- |
| `POST /dev/seed` | `admin` `view`; answers 404 unless `FUNCTIONS_EMULATOR` or `AGENCYOS_LOCAL_API` is `true`; 409 on a database that is not sample data | none | `{ seeded }`: the row count per table, after emptying and reseeding |

## Settings and the CRM

`/settings/...` (config lists and custom fields) and `/crm/...` are in [crm-data-reference.md](crm-data-reference.md#routes-and-access).

## Known gaps

These are accepted for now, not scheduled fixes.

- A caller with `view_reports`, `approve_reports` or `view_department` may read everyone's leave, not only their reports' or team's; the Leave page narrows the list in the browser. Leave is already shared across the team, so this is accepted until resourcing needs it.
- Sign-in does not require a verified email address. Admins add each user's email themselves, so a wrong address is an admin error, not something the API guards against.
