# Convergence Report — [Feature name]

> The Convergence Auditor compares every normative statement, user story, business rule, and acceptance criterion in `SPEC.md` against the final implementation and verification evidence. Perform a complete line-by-line review on every iteration, including after gap tasks are fixed.

## Audit metadata

- **Feature:** [Name]
- **Specification revision:** [Commit / revision]
- **Plan revision:** [Commit / revision]
- **Candidate revision:** [Commit]
- **Audit iteration:** [1, 2, ...]
- **Auditor:** [Name]
- **Date:** [YYYY-MM-DD]
- **Approval states:** `SPEC_STATUS: APPROVED`; `PLAN_STATUS: APPROVED`

## Overall status

```text
STATUS: NOT CONVERGED
```

Allowed final statuses are exactly `NOT CONVERGED` or `CONVERGED`.

## Line-by-line specification trace

Record every requirement-bearing heading, paragraph, user story, rule, and acceptance criterion. Include line references from the current `SPEC.md` revision. Do not skip statements because they appear descriptive; determine whether each creates an observable product obligation.

| SPEC.md line(s) / ID | Requirement | Implemented code and evidence | Test evidence | Result / gap |
|---|---|---|---|---|
| [Lines / AC-01] | [Requirement] | [Path, symbol, behavior] | [Test ID, command, result] | PASS / GAP |

## Additional constitution and plan checks

- [ ] Constitution requirements relevant to this feature are met.
- [ ] Approved plan, architecture, domain boundaries, schema, and authorization rules are met.
- [ ] All tasks in `TASKS.md`, including previously appended gap tasks, are resolved or explicitly shown to remain open.
- [ ] `CHECKLIST.md` is complete and backed by evidence.
- [ ] Required build, diff, Vitest, and Playwright gates pass on this candidate.
- [ ] Visual/accessibility and bundle requirements are verified where applicable.

## Gaps and convergence tasks

For every `GAP`, failed check, or missing evidence item:

1. Describe the expected behavior and actual behavior with reproducible evidence.
2. Append a uniquely numbered task (`T-GAP-01`, `T-GAP-02`, ...) to the **Convergence Gap Tasks** section of `TASKS.md`. Never overwrite earlier gap entries.
3. Set the overall status to `NOT CONVERGED` and list the new task IDs below.
4. Return the work to implementation. After fixes, rerun relevant tests and repeat the full line-by-line audit in a new report iteration.

| Gap | New appended task ID | Evidence | Resolution report / iteration |
|---|---|---|---|
| [Gap] | [T-GAP-NN] | [Evidence] | [Pending] |

## Verification evidence

| Gate | Exact command / procedure | Candidate | Result | Evidence |
|---|---|---|---|---|
| Production build | `npm run build` | [Commit] | PASS / FAIL | [Output] |
| Whitespace | `git diff --check` | [Commit] | PASS / FAIL | [Output] |
| Vitest | [Exact command] | [Commit] | PASS / FAIL | [Report] |
| Playwright | [Exact command] | [Commit] | PASS / FAIL | [Report] |
| Visual / accessibility | [Routes and viewports] | [Commit] | PASS / FAIL | [Evidence] |

## Final decision

When any gap, failed required gate, missing trace row, unresolved task, or unsupported claim remains, the report **must** say `STATUS: NOT CONVERGED`. Append gap tasks and continue the loop.

Only when every in-scope specification requirement is implemented and verified, every required gate passes, and the trace matrix has no gaps may the report say:

```text
STATUS: CONVERGED
```

`CONVERGED` means ready for human review and then commit/merge under repository policy. It does not itself authorize an agent to commit, merge, deploy, or publish.

- **Final auditor:** [Name]
- **Final candidate revision:** [Commit]
- **Outstanding gaps:** [None / task IDs]
- **Final evidence:** [Links / paths]
