# Execution Tasks — [Feature name]

> Populate executable tasks only after both approval gates are satisfied. Execute tasks in order unless an approved plan explicitly identifies independent work. Each task must be atomic, reviewable, and traceable to specification acceptance criteria.

## Execution rules

- Every task has a unique ID, exact file paths, a concrete result, dependencies, acceptance-criterion references, and verification commands.
- Do not start a task while its dependency or required approval is incomplete.
- Keep tasks small enough to review independently. Record actual results; never mark a task complete based on intention.
- When scope or architecture changes, stop and obtain the required renewed approval before continuing.
- Gap tasks are append-only. Never delete, renumber, or rewrite a prior convergence-gap entry; mark its resolution in a later audit entry.

## Ordered implementation tasks

### T01 — [Atomic outcome]

- **Status:** `PENDING`
- **Depends on:** [None / task IDs]
- **Acceptance criteria:** [AC IDs]
- **Exact files:**
  - `[path/to/file]`
- **Work:** [One bounded change]
- **Verification:**
  - `[exact command]`
- **Evidence / result:** [Pending]

### T02 — [Atomic outcome]

- **Status:** `PENDING`
- **Depends on:** `T01`
- **Acceptance criteria:** [AC IDs]
- **Exact files:**
  - `[path/to/file]`
- **Work:** [One bounded change]
- **Verification:**
  - `[exact command]`
- **Evidence / result:** [Pending]

## Convergence Gap Tasks — Append Only

> The Convergence Auditor appends a new task here for every requirement gap, failed check, or missing evidence item. Use IDs `T-GAP-01`, `T-GAP-02`, and so on. Do not edit or remove previous entries; append resolution notes to the audit report or add a later task.

### T-GAP-01 — [Gap title]

- **Detected in report / iteration:** [Reference]
- **Requirement / AC:** [SPEC.md line or AC ID]
- **Gap and evidence:** [Observed missing or incorrect behavior]
- **Exact files:** [Paths]
- **Required correction:** [Atomic action]
- **Verification:** [Exact command and expected evidence]
- **Status:** `PENDING`

