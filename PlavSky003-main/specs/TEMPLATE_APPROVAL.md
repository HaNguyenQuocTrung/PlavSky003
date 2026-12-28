# Human Approval Log — [Feature name]

> This is a persistent human decision record. Agents may prepare evidence and request review, but must never change a status to `APPROVED`, impersonate a reviewer, or proceed through a gate without the corresponding human decision recorded here.

## Current gate status

```text
SPEC_STATUS: PENDING
PLAN_STATUS: PENDING
```

Allowed values are exactly `PENDING`, `APPROVED`, and `REJECTED`.

## Specification decision

- **Status:** `PENDING`
- **Reviewer:** [Name or unassigned]
- **Reviewed at:** [YYYY-MM-DD HH:MM timezone, or blank]
- **Specification revision:** [Commit / revision]
- **Reviewer notes:** [Questions, requested changes, or approval rationale]

Decision record:

| Timestamp (with timezone) | Reviewer | Decision | Revision | Notes |
|---|---|---|---|---|
| [YYYY-MM-DD HH:MM TZ] | [Name] | PENDING | [Revision] | Awaiting human review |

## Technical plan decision

- **Status:** `PENDING`
- **Reviewer:** [Name or unassigned]
- **Reviewed at:** [YYYY-MM-DD HH:MM timezone, or blank]
- **Plan revision:** [Commit / revision]
- **Reviewer notes:** [Questions, requested changes, or approval rationale]

Decision record:

| Timestamp (with timezone) | Reviewer | Decision | Revision | Notes |
|---|---|---|---|---|
| [YYYY-MM-DD HH:MM TZ] | [Name] | PENDING | [Revision] | Awaiting human review |

## Gate enforcement

1. `SPEC_STATUS` must be `APPROVED` before an agent creates or advances `PLAN.md` beyond a clearly marked draft. A rejected or pending specification returns to specification revision and review.
2. `PLAN_STATUS` must be `APPROVED` before an agent creates executable implementation tasks or writes feature code. A rejected or pending plan returns to plan revision and review.
3. Any material change to approved user outcomes invalidates the affected specification approval. Any material architecture, data, route, security, or test-strategy change invalidates plan approval until reviewed again.
4. Only the named human reviewer may record a decision. Record reviewer, timestamp with timezone, reviewed revision, and notes for every decision. Append new decision rows; do not erase prior decisions.
5. A status without a matching decision record and reviewed revision is not valid approval.
