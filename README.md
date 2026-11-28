<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/e030b735-5075-4b5e-8641-85d18e014451

## Run Locally

**Prerequisites:** Node.js

1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

### Debug accounts (local development only)

The login screen can show one-click debug accounts for the seeded staff. They only appear in `npm run dev` builds, and only when `VITE_DEBUG_ACCOUNT_PASSWORD` is set in `.env` (see `.env.example`). The same password is used by the dev overlay's "provision auth users" action. Never set this variable for a deployed environment.

### Sample data

The dev overlay's **reset database** action wipes the connected Firestore project and loads the seed in `src/data/` (fictional organisations, people, touchpoints, opportunities, scores and CRM configuration). Only use it against a development project.

### Tests

`npm run test` runs the Vitest unit tests for the pure logic in `src/utils/` and the seed integrity checks in `src/data/`.

## CRM

The CRM tracks relationships through two linked records:

- **Organisations** — a nestable tree (group → company → division → department → team, with level names set by you). Internal (your own group) and external organisations are set at the top level and inherited below. People, projects and touchpoints can sit at any level, and totals roll up the tree.
- **People** — each belongs to one organisation unit, has an owner, journey stage, contact frequency, scores, playbook, connections and links. Moving someone keeps their history.

Around them: **touchpoints** (log from the sidebar or any person/organisation page, with next steps and stage changes; click one to read it or add an update), the **pipeline** (projects from Lead to won or lost, with the people involved, value score, "influenced" and single-thread risk flags — edited from each project's Relationships card), and **Insights** (KPIs, funnel, influence map, top organisations, activity, overdue next steps, and relationship cover for people and organisations).

### Configuring it for your organisation

Nothing company-specific is hard-coded. In **Admin**:

- **Lists** — organisation unit types, markets, archetypes, leadership levels, touchpoint types, journey stages, playbook sections, tag groups and tags (icon, colour, featured flag and optional alert).
- **Scoring** — rating scales and composite scores (factors, scale, tiers), which apply to people and/or organisations, the two axes and quadrant labels of the influence map, and the project value scale. Dimensions already used in scores are archived rather than deleted.
- **Settings** — inactivity threshold, rescore interval, the label for an external system reference, and the word used for an organisation.

These tabs need the `manage_config` admin permission.
