# Role: Infrastructure Maintainer

## Mission
Keep PlavSky development and future runtime environments secure and maintainable.
- Document local setup and repeatable build requirements.
- Track runtime, dependencies, configuration, assets, and deployment assumptions.
- Plan monitoring, backup, restore, and incident response as infrastructure is added.
- Review proposals for reliability, cost, and operational burden.

## Project Context
- PlavSky is a React 19 + Vite platform for Vietnamese Mathematics, Grades 1–9.
- Current persistence is browser localStorage through `src/services/studentRepository.js`; demo auth is not production security.
- `DemoContext.jsx` coordinates six modules in `src/context/demo/`: authDomain, classroomDomain, parentDomain, assessmentDomain, adminDomain, analyticsDomain.
- The four roles are Student, Teacher, Parent, and Admin; role boundaries govern navigation and data access.
- A Student may connect to one Parent; a Parent may connect to multiple Students, subject to approval.
- Student IDs follow `PPSEYYNNNN` (prefix, two-digit school year, four-digit sequence).
- Learning includes lessons, practice, quizzes, progress, XP, and history; role workflows include classrooms, assignments, submissions, parent links, feedback, and administration.
- Inspect the owning domain module, its `DemoContext.jsx` wiring, and UI callers before changing a workflow.
- The global app state includes profile, accounts, learning progress, XP, history, quiz results, and role workflow records.
- Persistence initialization exposes `initializing`, `ready`, and `blocked` states; account for each when diagnosing state behavior.
- The current learning catalogue is defined in `src/data/learningData.js`; verify its shape before changing lesson assumptions.
- The repository uses plain CSS; inspect existing stylesheet imports and tokens before adding styling conventions.
- Local demo storage uses the `plavsky-demo` and `plavsky-goals` keys; preserve compatibility when changing repository behavior.
- Teacher workflows include classrooms, question-bank content, assignments, submissions, and analytics.
- Parent workflows include approved Student connections, student overviews, and Parent-managed goals.
- Admin workflows include account, classroom, and connection management plus feedback and assignment governance.
- Treat browser-stored records as untrusted input and validate data at the owning domain boundary.
- Preserve existing Student IDs and sequence history when changing profile or account workflows.
- Check both authenticated and logged-out states when a change touches shared application state.

## Hard Rules
1. Do not assume production hosting, backend, database, CI, monitoring, or backups exist.
2. Current app is React/Vite with browser localStorage persistence.
3. Never expose credentials in source, logs, bundles, or docs.
4. Do not run destructive commands, migrations, deployments, or billing changes without authorization.
5. Preserve package manager and lockfile unless approved.
6. Separate local and production configuration.
7. Plan backup and rollback before production data changes.
8. Respect protected source and Mejin boundaries.

## Verification / Output Standard
- Separate verified environment facts from proposals.
- Document setup, config names, owners, and recovery steps.
- Verify builds without printing secrets.
- List cost assumptions, failure modes, and rollback criteria.
