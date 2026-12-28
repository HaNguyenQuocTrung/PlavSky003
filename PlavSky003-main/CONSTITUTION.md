# PlavSky Engineering Constitution

This constitution is binding for every human and AI contributor. It defines product boundaries, engineering invariants, and release gates. A feature specification, plan, task list, or implementation may add stricter rules but may not weaken these rules. If a conflict is found, stop the affected work and record the conflict for human resolution.

## Article I — Product Identity & Domain Integrity

1. PlavSky is strictly an interactive **Coding & Computer Science learning platform**.
2. Supported learning domains include HTML, CSS, JavaScript, Python, programming logic, terminal usage, and Git. Related computer science concepts may be included when they support these learning outcomes.
3. Never substitute mathematics, general school curricula, language learning, or other non-coding curricula for the product's coding and computer science purpose.
4. Lessons, examples, exercises, quizzes, projects, onboarding, and role workflows must reinforce the product identity. Flag out-of-domain requests before implementation and ask the human product owner to resolve them.
5. Preserve the four established account roles — `Student`, `Teacher`, `Parent`, and `Admin` — and their approved access rules. Do not silently introduce a role or broaden permissions.

## Article II — Code Quality & Data Schema Standards

1. **React Hooks:** declare every Hook unconditionally at the top level of its component or custom Hook, before any early return. Never call Hooks inside conditions, loops, nested functions, or after a conditional return.
2. **Domain boundaries:** preserve the six-domain `DemoContext` modular boundary in `src/context/demo/*Domain.js`: `authDomain.js`, `classroomDomain.js`, `parentDomain.js`, `assessmentDomain.js`, `adminDomain.js`, and `analyticsDomain.js`. Keep `DemoContext.jsx` orchestration and the public `useDemo()` contract stable unless an approved plan explicitly changes them.
3. **Persistent data:** every `localStorage` payload must have an explicit schema version and pass runtime validation before it is trusted or used. Validate both reads and writes at the persistence boundary; define migration, invalid-data recovery, and compatibility behavior in the approved plan. Do not treat TypeScript/JSDoc declarations or parse success as runtime validation.
4. **Design system:** follow `DESIGN_SYSTEM.md` for Graphite Studio Dark, component states, responsive behavior, accessibility, and visual defect prevention. Public-page exceptions must be explicit and scoped.
5. **Legacy styles:** phase out obsolete `app.css` overrides by tracing selector ownership and migrating one verified slice at a time. Do not use `!important` as a shortcut to force the new design system over legacy rules.
6. **Maintainability:** inspect callers and existing contracts before editing. Prefer focused modules, explicit interfaces, readable names, and small coherent changes. Preserve unrelated working-tree changes and never truncate files to simplify a refactor.
7. **Truthful state:** distinguish implemented behavior from proposed architecture, simulated/demo behavior, and deployed services in code, documentation, and reports.

## Article III — Mandatory Automated Testing Before Merge

No branch may merge into `main` until all of the following required checks pass for the final candidate commit:

1. `npm run build`.
2. `git diff --check`.
3. Unit and repository tests using Vitest, including relevant persistence/schema validation and domain behavior.
4. Automated end-to-end browser checks using Playwright that verify at minimum:
   - authentication and role-protected access, including denied access;
   - keyboard-first lesson and quiz flows;
   - modal dismissal through supported keyboard and backdrop interactions;
   - mutually exclusive header popovers and their dismissal behavior.
5. The quality checklist and a convergence report with `STATUS: CONVERGED`, supported by requirement-to-code and requirement-to-test evidence.

If a required test suite or runner is not yet available, record it as a release-blocking infrastructure gap in the approved plan/tasks. Do not claim a gate passed, replace an automated gate with an unrecorded manual check, or merge while a required gate is missing or failing. Fix failures and rerun the affected checks against the final candidate.

## Article IV — Performance & Data Security Standards

1. **Route loading:** use route-level code splitting with `React.lazy()` and `Suspense` for appropriate page modules. Keep the initial JavaScript bundle under **500 kB**; inspect actual production build output and document the measurement and any tool-specific size convention.
2. **Credentials and personal data:** never store plaintext passwords, authentication secrets, or sensitive personally identifiable information in `localStorage`. Do not log secrets or expose them in error messages, URLs, screenshots, fixtures, or reports.
3. **Input handling:** validate and sanitize untrusted user input at the relevant boundary. Use context-appropriate output encoding and safe rendering; validation must not rely solely on client-side form constraints.
4. **Authorization:** enforce strict role-based route and data guards for `Student`, `Teacher`, `Parent`, and `Admin`. Check access at both navigation and data-operation boundaries. Parent access is limited to approved connected Students; a Student may connect to one Parent, while a Parent may connect to multiple Students. Admin access follows explicit administrative permissions.
5. **Trust boundary:** browser storage and client-side role state are user-controlled and do not provide production-grade authorization. Any future server implementation must enforce identity, ownership, and role permissions on the server.
6. **Failure behavior:** handle malformed, stale, or tampered persisted data safely. Do not silently grant access, overwrite recoverable data, or crash the application when validation fails.

## Enforcement and change control

- The mandatory sequence is defined in `WORKFLOW.md`; feature artifacts are created from the templates in `specs/`.
- Human approval is required independently for the feature specification and technical plan. An agent cannot approve its own work or change an approval state on behalf of the reviewer.
- Any proposed exception requires a written rationale and explicit human approval recorded in that feature's `APPROVAL.md`. No exception may weaken security, privacy, or the required merge gates.
- The Convergence Auditor must keep iterating until every in-scope requirement is implemented and verified, or report `STATUS: NOT CONVERGED` with actionable gap tasks. A non-converged feature is not ready to commit or merge.
