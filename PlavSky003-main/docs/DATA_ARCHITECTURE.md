# PlavSky Data Architecture Readiness

**Audience:** Trung, Tùng, and Minh  
**Status:** Design proposal; no database or AWS resources are deployed by this document.  
**Scope:** Current frontend-demo data model and a migration-ready architecture.

## 1. Executive summary

PlavSky currently runs as a React/Vite frontend demo. `DemoContext` loads and writes one serialized application-state object through `studentRepository` under the browser local-storage key `plavsky-demo`. Most role-specific profiles, learning data, classrooms, connections, questions, assignments, submissions, feedback, codes, and Admin activity live in that shared object. Student Goals use a second key, `plavsky-goals`, managed by `GoalsContext`. These are browser-local persistence mechanisms, not a backend, secure identity service, or shared multi-user store.

The current model is convenient for a demo but creates a large read/write unit, weak concurrency guarantees, and cross-account coupling. Some data is embedded in arrays or account snapshots rather than independently keyed records. Several identifiers and derived values are useful projections, not authoritative facts.

**Recommendation:** Use a hybrid architecture (Option C): keep the curated, mostly static learning curriculum in versioned JSON/S3, and store mutable user-created content and learner/application records in DynamoDB. Use a small number of purpose-specific DynamoDB tables rather than a single application-wide table. This avoids moving stable lesson content into a write-oriented database while supporting future Question Bank and collaboration features. If the team expects all curriculum to become dynamically authored, revisit Option B.

## 2. Current-state architecture

### 2.1 Persistence and session boundary

- `DemoProvider` calls `readStudentData`/`writeStudentData`; the repository serializes the whole DemoContext state to `localStorage` key `plavsky-demo`.
- The context state contains both the active account snapshot and shared records. `accounts` is the account registry; the active profile and learning fields are also copied into the top-level active session state.
- `getStoredAccounts` builds a validated role-consistent account list and overlays the active snapshot for the active account. Login switches the top-level active snapshot; logout clears it and carries forward shared collections.
- `GoalsProvider` independently reads/writes `plavsky-goals`. Student goal records use the legacy goal shape and are not associated with an account by the shown schema. Parent-created goals are separate `parentGoals` records in DemoContext, explicitly associated with Parent and Student emails.
- Persistence validation rejects malformed current data instead of overwriting it. It is not a versioned database migration system. The application stores all data in the browser profile and has no cross-device or concurrent-user synchronization.
- Several write handlers use functional state updates; validation and permissions are implemented in client code. These are demo safeguards and do not provide trusted authorization or atomic multi-client operations.

### 2.2 Data categories

| Category | Current location | Notes |
|---|---|---|
| Account registry and account-specific learning snapshots | `state.accounts[]`; active snapshot also at top level | The account snapshot includes common profile, role, progress, XP, activity history, quiz results, preferences, status, and optional registration timestamp. |
| Active session | Top-level `profile`, `progress`, `xp`, `history`, `quizResults`, preferences, `authenticated` | Switching users replaces this snapshot; it should not be confused with shared records. |
| Shared application records | Top-level arrays in the same `plavsky-demo` state | Connections, classrooms, codes, feedback, Question Bank, assignments, submissions, Parent goals, Admin activity. |
| Student-created goals | Separate `plavsky-goals` local-storage array | Legacy goal records are persisted outside DemoContext and have no owner field in the current GoalsContext record constructor. |
| Curated curriculum | Imported application data such as learning paths and quizzes | Current application content, not a user-owned record or DynamoDB item. Admin question views adapt built-in questions and Question Bank records into a common read view. |
| Historical records | Embedded histories, capped activity arrays, status histories, usage arrays, Admin activity list | Retention and event completeness differ by record type; some activity is capped or only stores the latest quiz result. |

### 2.3 Existing relationships and consistency observations

- Account identity is normalized email plus a single role duplicated as `account.role` and `account.profile.role`; account validation requires those values to agree. Student IDs are carried in Student profiles and are allocated from `studentSequence`.
- A Parent–Student connection references both email addresses and is represented as one record in `parentStudentConnections`. Approved connections gate Parent data selectors. A Student can approve/reject requests; Admin can change status subject to transition and single-approved-Parent checks.
- A classroom embeds `members`, `joinRequests`, and `invitations`. Its `teacherEmail` is the owner. Membership has no standalone record ID or independent event stream.
- Question Bank records have a creator email/name, typed content fields, timestamps, and an `archived` flag. Assignments embed question snapshots. Student submissions also preserve question snapshots and answer/grade data.
- Assignment metadata duplicates `className` as a snapshot alongside `classId`, and class membership is separately embedded in classroom state. Prefer IDs as references and treat names as display snapshots.
- Account learning data is duplicated between the active top-level snapshot and the corresponding account registry entry. A central account-snapshot policy is required to avoid stale or cross-account writes.
- `quizResults` is keyed by quiz ID and stores the latest result. It is not an immutable quiz-attempt history; overwriting a result loses the former attempt.
- Activity history is account-specific and capped at 30 entries in the current activity writer. Admin activity is capped at 500. These are retention policies, not complete audit archives.
- Registration codes store a `usageCount` and embedded usage entries; Expired and Exhausted are derived from expiry/max uses, while Revoked is stored.
- Existing account records may lack `status` or `registeredAt`; missing status is interpreted as active and missing registration date must remain unknown, not backfilled with a fabricated date.

## 3. Entity catalog and data dictionary

“Existing fields” below are fields represented by current frontend code. Some optional properties occur only on particular flows or older records. “Proposed” fields are explicitly future-schema recommendations, not claims about the existing app.

### 3.1 Identity and roles

| Entity | Purpose, identifier, existing attributes | Relationships, ownership, access, lifecycle |
|---|---|---|
| **Account** | Account registry entry. Identifier: normalized email in application logic. Existing: `email`, `role`, `profile`, `status` (`active`/`suspended`, older records may omit it), `registeredAt` (may be absent), plus learning snapshot fields described below. | Exactly one role: Student, Teacher, Parent, or Admin. Account itself owns its profile/snapshot. Public registration permits Student/Teacher/Parent; Demo Admin is initialized separately. Suspended accounts are blocked at sign-in. Proposed: stable immutable `accountId`, version, canonical email uniqueness record, explicit timestamps and status audit fields. |
| **Student Profile** | Embedded in `Account.profile`. Existing common fields include `name`, `email`, `role`; Student-specific fields include `studentId`, `enrollmentYear`, and `learningFocus`. | One Student account; linked to classrooms, connections, assignments/submissions, quizzes, progress, goals. Student ID is generated as `PPSEYYNNNN` from enrollment year and a sequence. Student can view own data; approved Parent and authorized Teacher/Admin selectors may inspect it. |
| **Teacher Profile** | Embedded in `Account.profile`. Existing fields include common profile plus `organization`. | One Teacher account owns classrooms and Question Bank entries, creates assignments, and grades submissions in owned classes. Admin can inspect. |
| **Parent Profile** | Embedded in `Account.profile`. Existing common fields plus `learnerEmail` and `relationship` from registration. | One Parent account can have multiple Student connection records; actual access is based on approved connection records, not the registration hint. Parent can view only approved connected Student data and manage Parent goals for that relationship. |
| **Admin Profile** | Embedded in `Account.profile`; common fields, role Admin. No Admin-specific schema is currently modeled. | Admin management actions require authenticated Admin role in UI/context. This is not a security boundary in browser code. Proposed backend authorization must be authoritative. |

### 3.2 Relationships and classrooms

| Entity | Purpose, identifier, existing attributes | Relationships, ownership, access, lifecycle |
|---|---|---|
| **Parent–Student Connection** | Relationship record. Current `id` is derived from Parent and Student emails. Existing: `parentEmail`, `studentEmail`, `studentId`, `studentFirstName`, `status`, `requestedAt`, optional `statusHistory[]` with `fromStatus`, `status`, `changedAt`, `changedBy`. | One Parent and one Student. Parent requests; Student approves/rejects; Admin may inspect/manage. Current intended transitions: pending → approved/rejected/disconnected; approved → disconnected; rejected/disconnected → pending. At most one approved Parent per Student; Parent can connect to multiple Students. Approved status gates Parent selectors. |
| **Classroom** | Teacher-owned learning group. Existing: `id`, `teacherEmail`, `name`, `subject`, `gradeLevel`, `description`, `status` (`active`/`archived`), `createdAt`, `members[]`, `joinRequests[]`, `invitations[]`; Admin actions may add `adminStatusUpdatedAt`. | Owned by one Teacher. Contains membership/request/invitation arrays and is referenced by assignments. Teacher manages owned class; Student access requires membership; Admin oversees all. Archive/restore preserves arrays and related assignments/submissions. |
| **Classroom Membership** | Approved Student membership, currently an email entry in `classroom.members[]`, not a separate entity. | Natural key is classroom + Student email. Student and Teacher workflows add members only after acceptance/approval. Proposed separate membership item with status, source, timestamps, and actor; supports uniqueness and history. |
| **Join Request** | Embedded request in `classroom.joinRequests[]`. Existing: `id` (class + Student email), `studentEmail`, `studentId`, `status`, `createdAt`. | Student requests; owning Teacher approves/rejects. Pending invite/request conflicts are checked. Proposed explicit history and resolved timestamp/actor; current request status is mutable and event history is not retained. |
| **Teacher Invitation** | Embedded invitation in `classroom.invitations[]`. Existing: `id`, `studentEmail`, `studentId`, `status`, `createdAt`. | Created by owning Teacher; Student accepts/declines. Acceptance adds membership and may resolve a pending join request. Proposed explicit decision timestamp and actor/event history. |

### 3.3 Content, assignments, and learning evidence

| Entity | Purpose, identifier, existing attributes | Relationships, ownership, access, lifecycle |
|---|---|---|
| **Question Bank Question** | Teacher-authored reusable question. Existing: `id`, `type` (Multiple Choice, True / False, Short Answer), `question`, `choices`, `correctAnswer`, `explanation`, `subject`, optional `level`, `topic`, `difficulty`, `tags[]`, `creator{email,name}`, `createdAt`, `updatedAt`, `archived`, `archivedAt`. | Owned by creator Teacher; Admin may manage all. Active questions can be selected for new assignments. Archive excludes new selection but does not delete assignment snapshots. |
| **Assignment** | Classroom work created by Teacher. Existing: `id`, `teacherEmail`, `classId`, `className` snapshot, `title`, `instructions`, `questions[]` snapshots, `totalPoints`, `startDate`, `dueDate`, `allowLateSubmissions`, `status` (`draft`/`published`/`archived`), `createdAt`, `updatedAt`, `publishedAt`, `archivedAt`; Admin archive may retain `archivedFromStatus`. | Owned by Teacher, targeted to a Teacher-owned classroom. Published assignments are visible to eligible members. Admin and owning Teacher may inspect; archive must preserve submissions. Published snapshots must not be silently rewritten after attempts begin. |
| **Assignment Question Snapshot** | Immutable-in-practice copy embedded in `Assignment.questions[]`; copied again to submission at start. Existing: source `questionId`, type, text, choices, answer, explanation, subject, level, topic, difficulty, tags, `points`. | Belongs to assignment version; copied to each submission snapshot to preserve exact evaluated content. Proposed: explicit `snapshotVersion` or content hash and assignment version. |
| **Student Submission** | One Student’s work on an assignment. Existing: deterministic `id` from assignment + Student email, `assignmentId`, `studentEmail`, `status` (`in_progress`, `submitted`, `graded`), `answers`, `questionSnapshots[]`, `autoScore`, nullable `score`, `totalPoints`, `feedback`, `manualGrades`, `startedAt`, `updatedAt`, nullable `submittedAt`, nullable `gradedAt`. | Belongs to one assignment and Student; Student can read/write own work; owning Teacher can review/grade; Admin can inspect. Should be unique on assignment + Student. |
| **Grading Record** | Currently embedded in submission. `manualGrades` maps question ID to score/feedback; submission also stores aggregate score, feedback, status, grader is not explicitly persisted. | Proposed separate append-only grading/revision record to preserve prior marks and grader identity. Existing manual grades and aggregate fields are current state, not a full grading history. |
| **Student Learning Progress** | Account snapshot fields: `progress` map of path IDs to completed lesson ID arrays, and `xp`. | Owned by Student. Student updates; Parent only through approved connection; Teacher only for Students on owned/approved classrooms; Admin full access. No standalone progress history/version currently modeled. |
| **Quiz Attempt and Result** | Existing `quizResults` object keyed by quiz ID with latest `score`, `total`, `date`; quiz completion may add an activity and XP. | Owned by Student, but only latest result per quiz is retained, so it is not an attempt ledger. Proposed immutable `QuizAttempt` keyed by Student + attempt ID, with quiz/content version, score, timestamps, and answers as policy permits. |
| **Learning Activity / History** | Account snapshot `history[]`; current entries include numeric `id`, `label`, `detail`, `date`; writer caps history at 30. | Owned by Student account; used by History, Parent monitoring (after approval), and Teacher analytics (owned class). Proposed append-only activity items with retention/expiry policy and pagination. |
| **Student Goal** | Separate `plavsky-goals` array managed by `GoalsContext`. Existing constructor adds `id`, `createdAt`, `completedAt`, plus UI fields such as `title`, `description`, `type` (`path`/`lessons`/`quiz`), `targetPathId`, `targetCount`, `deadline`. | Current goal object has no demonstrated account owner field; storage is a shared browser key. Progress/status is derived from current learning data in UI. Proposed add `studentAccountId`, status/version; preserve separate from Parent goals. |
| **Parent Goal** | In DemoContext `parentGoals[]`. Existing: `id`, `parentEmail`, `studentEmail`, `title`, `description`, `target`, `deadline`, `progress`, `status`, `createdAt`, `updatedAt`. | Owned by a Parent for a specific Student; create/edit/delete requires current approved connection and matching owner/Student pair. Separate from Student Goals. |

### 3.4 Administration and feedback

| Entity | Purpose, identifier, existing attributes | Relationships, ownership, access, lifecycle |
|---|---|---|
| **Feedback** | Global submission. Existing: `id`, category, subject, description, route, `submitter{email,role,name}`, `submittedAt`, status (`New`, `In Review`, `Resolved`, `Closed`), `statusHistory[]`, `internalNotes[]`. | Submitter may be unauthenticated or an account; Admin manages status and notes; ordinary users do not get global feedback access. Notes are Admin-only. Status history is appended on changes. |
| **Teacher Registration Code** | Admin-issued token. Existing: `id`, `code`, `createdAt`, `expiresOn`, `maxUses`, `usageCount`, stored status (`active`/`revoked`), `usages[]` containing email and `usedAt`. Expired/Exhausted are derived. | Admin creates/revokes; Teacher registration consumes one use on success. A client-side code is not secure. Proposed store only a strong token hash, atomic usage counter and redacted usage audit; never return token hash to public clients. |
| **Admin Activity History** | Shared `adminActivity[]`, capped at 500. Existing: `id`, `action`, `recordType`, `recordId`, `summary`, `actorEmail`, `actorName`, `timestamp`. | Admin actions such as account status, classroom archive/restore, relationship status, and assignment archive/restore append events. No events are fabricated before tracking exists. Proposed immutable server-side audit log with actor ID, request/correlation ID, previous/next values as appropriate, and retention. |

## 4. Relationship diagram

The following diagram describes current logical relationships. The bracketed legacy Student Goal store is separate and its owner is not currently modeled.

```mermaid
erDiagram
  ACCOUNT ||--o| STUDENT_PROFILE : has
  ACCOUNT ||--o| TEACHER_PROFILE : has
  ACCOUNT ||--o| PARENT_PROFILE : has
  ACCOUNT ||--o| ADMIN_PROFILE : has
  PARENT_PROFILE ||--o{ PARENT_STUDENT_CONNECTION : requests
  STUDENT_PROFILE ||--o{ PARENT_STUDENT_CONNECTION : approves
  TEACHER_PROFILE ||--o{ CLASSROOM : owns
  CLASSROOM ||--o{ CLASSROOM_MEMBERSHIP : contains
  STUDENT_PROFILE ||--o{ CLASSROOM_MEMBERSHIP : joins
  CLASSROOM ||--o{ JOIN_REQUEST : receives
  CLASSROOM ||--o{ TEACHER_INVITATION : issues
  TEACHER_PROFILE ||--o{ QUESTION_BANK_QUESTION : authors
  CLASSROOM ||--o{ ASSIGNMENT : hosts
  TEACHER_PROFILE ||--o{ ASSIGNMENT : creates
  ASSIGNMENT ||--|{ ASSIGNMENT_QUESTION_SNAPSHOT : freezes
  ASSIGNMENT ||--o{ STUDENT_SUBMISSION : receives
  STUDENT_PROFILE ||--o{ STUDENT_SUBMISSION : submits
  STUDENT_SUBMISSION ||--o{ GRADING_RECORD : receives
  STUDENT_PROFILE ||--o{ LEARNING_PROGRESS : owns
  STUDENT_PROFILE ||--o{ QUIZ_ATTEMPT : completes
  STUDENT_PROFILE ||--o{ LEARNING_ACTIVITY : generates
  STUDENT_PROFILE ||--o{ STUDENT_GOAL : owns
  PARENT_PROFILE ||--o{ PARENT_GOAL : creates
  STUDENT_PROFILE ||--o{ PARENT_GOAL : monitors
  ACCOUNT ||--o{ FEEDBACK : submits
  ACCOUNT ||--o{ ADMIN_ACTIVITY : performs
  ADMIN_PROFILE ||--o{ REGISTRATION_CODE : issues
```

In the current implementation, several diagram entities are embedded arrays or object maps rather than separate stored records. The diagram is conceptual, not a claim about current tables.

## 5. Business rules and enforcement layers

| Rule | Data modeling / DynamoDB | Application validation | Backend authorization / service |
|---|---|---|---|
| Exactly one role per account | One canonical role attribute; constrain to enum in service/schema. | Registration accepts only public roles; Admin bootstrap separately; role is not editable. | Derive permissions from trusted identity claims and canonical account record; never trust submitted role. |
| Unique normalized email | Account PK can be normalized email, or unique-email lock item. Conditional `PutItem` prevents duplicate. | Normalize before lookup and registration. | Authentication service resolves the canonical identity and rejects duplicate/racing creations. |
| Unique Student ID | Student ID lock item or transactionally created mapping; a GSI alone cannot guarantee uniqueness. | Generate/validate format; preserve existing IDs during migration. | Conditional allocation transaction; protect against concurrent registrations. |
| At most one approved Parent per Student | Connection key design provides efficient lookup; no native cross-item uniqueness constraint. | Validate pending/approved transitions. | Transactionally check Student connection partition and conditionally approve; serialize concurrent approvals. |
| Student approves Parent request | Store requester, current status, actor and event history. | UI offers Student decision; do not auto-approve. | Authorize Student identity to transition only their request; Admin actions explicitly audited. |
| Parent learning access requires approval | Connection records are indexed by Parent and Student. | Existing selectors filter approved records. | Every read request checks server-side approved relationship; a client filter alone is insufficient. |
| Teacher owns classes/questions/assignments | Store owner IDs on each owned entity and references. | Existing handlers compare Teacher email/owner. | Derive Teacher from authenticated principal and enforce owner predicates on every read/write. |
| Student needs approved classroom membership | Membership is a separate keyed entity/status. | Existing UI and assignment actions check membership. | Authorize each classroom/assignment read, submission create/update, and analytics query against active membership policy. |
| Assignment uses active Question Bank source | Keep question owner/status and assignment snapshot/version. | Validate selected IDs and active status at create/update/publish. | Transaction/conditional check for source availability at publication; immutable snapshot stored with assignment version. |
| Published snapshots do not change with source edits | Embedded snapshot or immutable versioned question record. | Never rebuild existing snapshots from the current bank. | Enforce append-new-version semantics; preserve assignment/submission snapshot references. |
| Submissions/grading remain intact | Submission key unique by assignment + Student; grading revision items append-only. | Validate answer IDs and grade bounds. | Check Student membership/ownership and Teacher assignment ownership; conditional version updates prevent lost grading writes. |
| Suspended accounts cannot sign in | Account status on canonical identity item. | Current UI blocks suspended status. | Authentication/session middleware denies login and invalidates/rechecks sessions after suspension. |
| Archive preserves history | Status/timestamp fields; do not cascade delete. | Archive/restore actions preserve related items. | No destructive cascade; update access policy for new activity while retaining historical reads as required. |
| Code limits and one-time use | Code item plus atomic counter; usage records keyed by code/user/time. | Validate expiry, max uses, revocation. | Transactional conditional counter increment + account creation + usage record; prevent concurrent overuse. |
| Admin activity is auditable | Append-only audit item, partitioned and indexed. | Capture action metadata; do not fabricate prior events. | Server writes immutable actor/target/time event atomically with administrative mutation where feasible. |

## 6. DynamoDB design proposal

### 6.1 Option C table structure

Use **two DynamoDB tables plus versioned S3 content** as the initial target. Keep the table count small, but separate account identity from application records and keep large/static curriculum assets out of DynamoDB.

1. **`PlavSkyAccounts`** — canonical account identity and role profiles.
   - `PK = ACCOUNT#<normalized-email>`, `SK = PROFILE`
   - Student profile attributes (including immutable Student ID) may be on the profile item; Teacher/Parent-specific fields are role-specific attributes in the same canonical profile item.
   - Optional `GSI1`: `GSI1PK = STUDENTID#<studentId>`, `GSI1SK = ACCOUNT#<email>` for lookup; a separate Student ID lock item/transaction is still required for uniqueness.
   - Optional sharded Admin listing index: `GSI2PK = ACCOUNTLIST#<role>#<status>#<bucket>`, `GSI2SK = <createdAt>#<email>`. A deterministic hash bucket permits pagination without one global hot partition. The same account can be represented in multiple index buckets only as index attributes, not duplicate authoritative accounts.

2. **`PlavSkyRecords`** — mutable Question Bank, relationship, classroom, assignment/submission, progress, feedback, code, goal, and audit records. Use item collections and explicit indexes for known access patterns. Keep entity ownership and status on each authoritative item. Do not rely on joins.
   - `PK` and `SK` encode the access pattern. Store compact projections on relationship/membership items where needed.
   - Store assignment snapshots on the immutable assignment version item; submissions refer to the exact version and copy snapshots only where a frozen per-submission snapshot is needed for historical certainty.
   - Store activity as one item per event rather than an ever-growing list.

3. **Versioned S3 objects** — curated lessons, built-in practice questions and quiz definitions/media, with a content manifest/version stored in the application release or a small catalog item. JSON/S3 is not assumed to be deployed today. Public/client delivery must expose only content intended for learners; answer keys and assessment security require a protected service or separate server-side data, not a public S3 object.

If future requirements demand dynamically managed curriculum across all content, add a dedicated `PlavSkyContent` table (or move versioned content metadata into records) after measuring query and authoring needs. Avoid placing large videos, attachments, or unbounded logs as a single DynamoDB item.

### 6.2 Illustrative records table key patterns

These are proposed keys, not current fields:

| Entity / item | PK | SK |
|---|---|---|
| Parent connection, Parent view | `PARENT#<parentAccountId>` | `CONNECTION#<studentAccountId>` |
| Parent connection, Student uniqueness/read view | `STUDENT#<studentAccountId>` | `CONNECTION#<parentAccountId>` |
| Classroom metadata | `CLASS#<classId>` | `META` |
| Student membership | `CLASS#<classId>` | `MEMBER#<studentAccountId>` |
| Student-to-class access path | `STUDENT#<studentAccountId>` | `CLASS#<classId>` |
| Join request / invitation | `CLASS#<classId>` | `REQUEST#<studentId>#<requestId>` / `INVITE#<studentId>#<inviteId>` |
| Teacher-owned class index | `TEACHER#<teacherAccountId>` | `CLASS#<status>#<classId>` |
| Question and version | `QUESTION#<questionId>` | `VERSION#<version>#META` |
| Teacher's question listing | `TEACHER#<teacherAccountId>` | `QUESTION#<status>#<updatedAt>#<questionId>` |
| Question subject/topic listing | Index partition such as `QSEARCH#<subject>#<level>#<bucket>` | `<topic>#<difficulty>#<updatedAt>#<questionId>` |
| Assignment metadata and snapshot | `ASSIGNMENT#<assignmentId>` | `VERSION#<version>#META` (snapshot list if bounded) |
| Classroom assignment listing | `CLASS#<classId>` | `ASSIGNMENT#<startDate>#<assignmentId>` |
| Student submission | `ASSIGNMENT#<assignmentId>` | `SUBMISSION#<studentAccountId>` |
| Student's assignment lookup | GSI partition `STUDENT#<studentAccountId>` | `ASSIGNMENT#<dueDate>#<assignmentId>` |
| Student progress summary | `STUDENT#<studentAccountId>` | `PROGRESS#<contentVersion>` |
| Student quiz attempt | `STUDENT#<studentAccountId>` | `QUIZATTEMPT#<timestamp>#<attemptId>` |
| Student learning activity | `STUDENT#<studentAccountId>` | `ACTIVITY#<timestamp>#<activityId>` |
| Parent goal | `PARENT#<parentId>` | `GOAL#<studentId>#<goalId>` |
| Feedback record | `FEEDBACK#<feedbackId>` | `META`; notes/history as bounded child items or immutable events |
| Registration code | `REGCODE#<codeHash>` | `META`; usage items `USAGE#<timestamp>#<accountId>` |
| Admin activity | `ADMIN#<actorId>` | `EVENT#<timestamp>#<eventId>` |

An item may carry `GSIxPK/GSIxSK` attributes to support alternate access paths. Choose only indexes needed by measured queries; every GSI adds write cost and eventual-consistency behavior.

### 6.3 GSI mapping

| Index | Proposed keys | Supports | Notes |
|---|---|---|---|
| Accounts GSI1 | `STUDENTID#<id>` / account email | Student ID lookup | Use a transactional unique-ID reservation item; GSI eventual consistency is not uniqueness enforcement. |
| Accounts GSI2 | `ACCOUNTLIST#<role>#<status>#<bucket>` / `<createdAt>#<email>` | Admin paginated account lists by role/status | Shard buckets; search by arbitrary name/email substring still needs client-side filtering over pages or a search service. |
| Records GSI1 | `STUDENT#<studentId>` / `CLASS#<classId>` | Student’s approved class membership | Query class IDs, then fetch class details in bounded batches. |
| Records GSI2 | `TEACHER#<teacherId>` / `CLASS#<status>#<classId>` and optionally `QUESTION#...` | Teacher-owned classroom and question lists | If multiple entity types share the index, add type prefixes consistently. |
| Records GSI3 | `CLASS#<classId>` / `ASSIGNMENT#<date>#<id>` or separate assignment index | Assignments for class | Sort by start/due date; filter publication/status after key query or encode status in partition carefully. |
| Records GSI4 | `STUDENT#<studentId>` / `ASSIGNMENT#<dueDate>#<assignmentId>` | Student assignments/submissions | One membership query plus assignment/submission batch reads; do not return other Students' submissions. |
| Records GSI5 | `QSEARCH#<subject>#<level>#<bucket>` / topic/difficulty/date/question | Question Bank filtering | GSIs support equality and sort-prefix/range patterns, not arbitrary substring search or combinatorial filters without dedicated access-pattern indexes. |
| Records GSI6 | `FEEDBACK#<status>#<bucket>` / `<submittedAt>#<feedbackId>` | Admin feedback queues | Category and role filters may require extra index attributes or filtered pages. |
| Records GSI7 | `ADMINACTIVITY#<bucket>` / `<timestamp>#<eventId>` | Global Admin activity feed | Shard by time bucket or hash bucket to avoid one hot partition; merge pages across shards. |
| Records GSI8 | `CLASSSEARCH#<status>#<region-or-subject>` / normalized name prefix | Student browse and Admin class filtering | Name prefix only; substring search requires a search service or paginated scan. Avoid claiming DynamoDB supports arbitrary text search. |

No LSI is required initially. LSIs must be declared at table creation, share the base partition key, and do not solve the cross-partition queries above. Prefer GSIs and carefully defined query patterns.

### 6.4 Single-table versus multi-table

**Single-table advantages:** fewer tables, potentially fewer round trips for items in a shared aggregate, and convenient entity groups under one partition key.

**Single-table costs for this product:** many unrelated access patterns compete for index design; account identity and Student uniqueness become less obvious; permissions and item-type filtering are easier to get wrong; content and high-volume activity may have very different retention and capacity profiles; schema evolution becomes harder for a team still validating the domain.

**Recommended starting point:** two DynamoDB tables (`Accounts`, `Records`) plus S3 content. Keep authoritative item types explicit, maintain a written access-pattern index map, and use transactions for cross-entity invariants. This is a pragmatic multi-table design, not a claim that joins are available. If operational simplicity or cross-entity transactions later favor one table, consolidate only after workload evidence and migration planning.

## 7. Core access-pattern matrix

`GetItem`, `Query`, `BatchGetItem`, and transactional writes are proposed DynamoDB operations. Use pagination (`LastEvaluatedKey`) for every potentially unbounded collection. `Scan` is reserved for low-frequency administrative backfills or small datasets, not learner hot paths.

| Access pattern | Proposed key/query |
|---|---|
| Sign in and retrieve account by normalized email | `Accounts.GetItem(PK=ACCOUNT#<email>, SK=PROFILE)`; authentication must be backed by a trusted identity provider/service, not this lookup alone. |
| Retrieve account by Student ID | Query `Accounts.GSI1` on `STUDENTID#<id>`; enforce uniqueness using a transactional lock/reservation. |
| Retrieve Student profile and dashboard | Account `GetItem`, then Records `Query(PK=STUDENT#<id>)` for progress, recent activities and quiz attempts; paginate activity. |
| Retrieve approved Parent–Student connections | Query Parent partition and filter/index status; include status in sort/index key where approved-only view is frequent. |
| Retrieve all Students connected to Parent | Query `PK=PARENT#<parentId>`, paginate, select `status=approved`; do not fetch learner data until approval is confirmed. |
| Enforce one approved Parent per Student | Query Student partition and conditionally update connection in a transaction; reject a second approval atomically. |
| Retrieve Teacher-owned classrooms | Query `Records.GSI2` for `TEACHER#<teacherId>`; paginate; optionally status-keyed partitions. |
| Retrieve classroom members and pending requests | Query `PK=CLASS#<id>` and sort-key prefixes `MEMBER#`, `REQUEST#`; authorize owner or member based on operation. |
| Search available classrooms for Students | Query a status/subject/class-search GSI for exact filters/prefix; apply pagination. Arbitrary substring search needs a search index or bounded client filtering. |
| Retrieve Question Bank by owner, subject, grade, topic, status | Owner query via Teacher index; subject/level/topic via selected GSI combinations. Do not promise every arbitrary multi-filter combination without provisioned index/query plan. |
| Retrieve assignments for classroom | Query class assignment index/partition by `CLASS#id`; sort by start/due date; status filter or status-specific GSI. |
| Retrieve a Student's assignments and submissions | Query Student assignment GSI; batch-get assignment metadata by IDs; fetch own submission item by assignment + Student ID. Filter by approved class membership and publication status. |
| Retrieve assignment question snapshots | Get immutable assignment version item by assignment ID/version; use exact version referenced by submission. |
| Retrieve Student learning progress and history | Query `PK=STUDENT#id`, `SK=PROGRESS#` for progress; query `ACTIVITY#` descending with page/limit; attempts by `QUIZATTEMPT#`. |
| Retrieve Parent monitoring data for approved Students | Query Parent connection partition; verify approved state; for each approved Student query permitted progress/quiz/activity and assignment projections. Use bounded parallel reads and pagination. |
| Retrieve Teacher analytics for owned classrooms | Query Teacher’s class index; for each selected class query members and assignments, then submissions by assignment/class. Batch/aggregate with a backend reporting path for large rosters; do not expose unrelated records. |
| Admin global account oversight | Query sharded account role/status index and merge pages; separate detail reads. Avoid broad table scan for routine UI. |
| Admin global classroom/connection/question/assignment oversight | Query entity indexes partitioned by status/owner/time, paginate. Arbitrary text search is not a DynamoDB-native query. |
| Admin feedback queue | Query feedback status index ordered by submission time; optionally category/role index; paginate. |
| Retrieve Admin activity history | Query time/hash buckets from Admin activity GSI and merge pages ordered by timestamp. |
| Validate/consume Teacher registration code | Get code-hash item, conditionally increment uses while below max and unexpired/not revoked; transaction with account creation and usage record. |

## 8. Integrity, security, and lifecycle strategy

### 8.1 Guarantees and limits

- **DynamoDB can provide:** strongly consistent reads on base tables where requested; conditional writes; atomic updates to one item; ACID transactions across supported item/table limits in one AWS Region; TTL deletion for explicitly disposable data; encryption at rest and IAM/API-level access controls.
- **DynamoDB does not provide:** relational foreign keys/cascades, arbitrary joins, unique secondary-index values, transactional constraints across an unbounded workflow, substring search, or automatic business authorization.
- **GSIs are eventually consistent.** Use base-table reads/conditional writes for immediate security decisions and uniqueness/limit enforcement. Do not authorize on a possibly stale GSI result alone.
- **Backend authorization is mandatory.** Browser code, local storage, hidden UI, and client-side roles are untrusted. Resolve actor identity on the server and check ownership/membership/approved relationships on every request.

### 8.2 Critical transactions and idempotency

1. **Account creation:** conditional put on normalized account key plus conditional Student ID reservation when applicable. Reject existing identity; role becomes immutable after creation except an explicit audited migration/admin process.
2. **Parent approval:** transactionally read/check the Student’s approved connection invariant and conditionally update the pending relationship, recording actor and status event. Use idempotency token on the request/decision endpoint.
3. **Class membership:** membership item keyed by class + Student ensures uniqueness. Approval writes membership and resolves matching join request/invitation in one transaction. Define precedence when both request and invitation are pending.
4. **Assignment publication:** verify Teacher owner, active classroom, and active question records. Write immutable assignment version/snapshot and published status atomically. Later edits create a new draft/version or require explicit safe policy; do not mutate referenced historical snapshots.
5. **Submission:** key uniquely by assignment + Student. Conditional transition from `in_progress` to `submitted`/`graded` prevents duplicate submission and concurrent overwrite. Store assignment version on the submission. Grade revisions append with grader and timestamp; update current projection conditionally by version.
6. **Registration code:** store only a hashed token; conditional atomic counter update (`uses < maxUses`, code active, expiry valid) and account/usage writes in a transaction. Retry only with stable idempotency key.
7. **Admin actions:** change account/class/relationship/assignment state and append an immutable audit event in one transaction where feasible. Last-active-Admin protection must be checked transactionally; application pre-check alone is race-prone.

### 8.3 Lifecycle, retention, and recovery

- Archive means set status and timestamps; do not delete classroom membership, assignments, submissions, question snapshots, or grading records. Define what archived content remains readable and whether new activity is blocked.
- Suspension blocks future authentication and API access according to policy, but does not erase account or learning data. Re-activation restores access without rebuilding history.
- Relationship disconnect revokes Parent access immediately on authoritative read checks; retain its audit/status history and Student records.
- Questions are versioned; archiving affects future assignment selection, not existing assignments.
- Feedback notes and Admin audit events may contain sensitive details. Restrict access, define retention and export/deletion policy, and never expose notes to submitters.
- Set explicit retention periods for high-volume activity/attempt data, backups, audit logs, feedback, and registration usage. Do not use TTL until product/legal requirements are agreed.
- Enable point-in-time recovery and scheduled backups for DynamoDB tables before production use. Define restore drills, RPO/RTO, cross-region requirements, encryption/KMS ownership, and an incident procedure.

### 8.4 Hot partitions and item growth

- Avoid one global `PK=ADMIN` or `PK=FEEDBACK` receiving all writes. Shard Admin activity, feedback queues, and global listings by deterministic bucket or time window.
- A Student’s single partition can become write-hot if all progress/activity is stored under it. Keep progress summary separate from high-volume events, and shard activity by month or hash bucket if measurements warrant it.
- Do not embed unbounded arrays of activities, attempts, code usages, submissions, or histories. DynamoDB items have a 400 KB maximum; current local arrays have no such server limit.
- Assignment snapshots can be embedded when bounded and validated against item-size limits. For large assessments, store immutable question-version child items under an assignment version and page them.
- Admin directory search by arbitrary substring is not a DynamoDB key operation. Start with paginated query/filter for small demo-scale directories; add OpenSearch or another search service only if measured scale and UX require it.

## 9. Option comparison

| Dimension | Option A: JSON/S3 curriculum + DynamoDB learner data | Option B: curriculum and learner data in DynamoDB | Option C: hybrid static + dynamic content |
|---|---|---|---|
| Complexity | Low to medium; simple content release, separate learner API | Medium to high; content authoring/versioning, indexes, and learner writes share database | Medium; static curriculum pipeline plus mutable Question Bank/app data |
| Scalability | Good for static content delivery; DynamoDB scales learner records | Scales reads/writes, but static content uses DB capacity and needs careful partition/index design | Good separation: CDN/S3 serves static content; DynamoDB handles interactive records |
| Cost | Low for cacheable JSON/media; DynamoDB usage for learner data | Potentially higher for frequently read static content; cost depends on cache/query behavior | Often cost-efficient for current workload; some duplicated manifest metadata |
| Content management | Content changes via source/release process; less dynamic authoring | Database tools/admin workflows can update content, with strong versioning needs | Curated lessons released as assets; Teacher Question Bank and dynamic records in DB |
| Query performance | Static content fetched efficiently; learner queries tailored in DynamoDB | Fast if access patterns and indexes are designed; broad content queries can be awkward | Static delivery and learner queries each use suitable storage |
| Maintainability | Clear division but no reusable DB catalog for mutable content | One persistence paradigm but more schema/index coupling | Clear separation by lifecycle: immutable curriculum vs mutable authored/learner data |
| Future expansion | Fine for static courseware; dynamic content bank needs additional model | Strong for fully dynamic content/question catalog if well governed | Supports teacher-created bank, assignments and submissions while retaining static curriculum simplicity |
| Operations | S3/CDN content releases plus DynamoDB backup/security | More DynamoDB tables/indexes, migrations, content moderation/versioning | S3/CDN release pipeline plus DynamoDB operations; moderately higher than A |

### Recommendation: Option C

The current built-in learning paths and quizzes are shipped application data, while Teacher Question Bank entries and assignments are user-generated and need ownership, filtering, archiving, and transactional links. Option C matches these different lifecycles: version curated JSON/content assets in S3 and keep mutable Question Bank/learner/application records in DynamoDB. It avoids spending database capacity on immutable content and makes curriculum releases reviewable.

Option B is reasonable if the product commits to database-managed curriculum editing, publishing workflows, localization, and frequent content changes. It should not be selected simply because all state is currently aggregated in DemoContext. Option A is a simpler near-term deployment if Question Bank itself remains a modest dynamic feature; Option C gives a clearer boundary for future content management.

## 10. Migration roadmap

### Phase 0 — inventory and freeze the export contract

1. Export a copy of each browser’s `plavsky-demo` and `plavsky-goals` values without modifying source storage.
2. Record export timestamp, app/schema version if available, role, account count, and entity counts. Protect exports as sensitive data.
3. Preserve original Student IDs; do not regenerate or infer them from account order.
4. Detect malformed JSON, duplicate normalized emails/Student IDs, role/profile mismatches, duplicate connections/memberships/submissions, orphan references, invalid timestamps, and legacy missing fields. Produce a review report; do not silently discard or invent data.

### Phase 1 — canonical identity and mapping

1. Normalize email casing/whitespace and create one canonical Account per identity. Resolve duplicates manually with an explicit merge policy; never merge different roles automatically.
2. Map the existing `profile.role` and account `role` only when consistent and one of the four supported roles. Quarantine conflicts for review.
3. Add immutable account IDs while preserving email as a unique login attribute. Map current Student ID exactly; allocate locks for the preserved values before allowing new Student registrations.
4. Map legacy account snapshots to account profile and learning records. Distinguish missing status/registration dates from actual `active`/known dates.

### Phase 2 — shared entities and references

1. Convert Parent connections, classrooms, memberships, join requests, and invitations into separate items. Deduplicate by natural key after review; preserve status and embedded timestamps.
2. Convert Teacher Question Bank records to versioned question items with creator and archived state.
3. Convert assignments to versioned records. Preserve `teacherEmail`, `classId`, title, dates, status, total points, and the exact embedded question snapshots. Store `className` as a historical display snapshot, not as the authoritative classroom identity.
4. Convert submissions by assignment + Student, preserving answers, status, submitted/graded dates, scores, manual grades, feedback, and per-submission snapshots. Validate that each referenced Student/class/assignment exists; quarantine orphans rather than deleting them.
5. Convert feedback, code usage, Parent goals, and Admin activity as distinct owned records. Keep Student Goals separate; decide account ownership before migrating legacy goal rows.

### Phase 3 — learning evidence and content

1. Convert `progress` map arrays and XP to Student learning records. Deduplicate lesson IDs without changing completed meaning; retain source data for rollback.
2. Migrate each current quiz result as a **latest-known result**, not as a fabricated attempt. Add a migration provenance marker and no attempt identifier unless a real prior attempt record exists.
3. Convert `history[]` entries preserving current IDs/labels/details/timestamps and indicate that older history may already have been capped.
4. Publish curated JSON/content as immutable versioned assets and record the content version used by progress/quiz records where known. Do not guess historical content versions when absent.

### Phase 4 — dual validation, cutover, rollback

1. Build idempotent import tooling with a source-record key and migration batch ID. Re-running a batch must not duplicate records.
2. Compare per-role account counts, Student IDs, progress lesson counts, XP, quiz latest results, classroom rosters, connection statuses, assignment question hashes, submission status/answers/scores, goal counts, feedback, code uses, and audit entries.
3. Run authorization tests for every role and ownership boundary, including suspended accounts, disconnected Parent, nonmember Student, unrelated Teacher, and cross-Student submission access.
4. During a controlled transition, use a read-only shadow comparison or a short write freeze; avoid naïve dual writes without an idempotency/reconciliation plan.
5. Keep original local exports read-only and encrypted until validation sign-off. Roll back by routing reads/writes to the previous client release and restoring the pre-cutover data snapshot; never overwrite newer production records with an old full-state blob.
6. After sign-off, define deletion/retention for local browser data and exports. Communicate that local demo data was not automatically synchronized across users/devices.

## 11. Open questions for team decision

1. What identity provider and authentication/session mechanism will be authoritative? Is normalized email an immutable login identifier or can users change email with verified migration?
2. Should account suspension revoke active tokens/sessions immediately, or at next API request/refresh?
3. Does Student ID need to remain human-readable and globally unique across environments/tenants? What is the issuance policy if legacy IDs conflict?
4. Can a Parent re-request after rejection/disconnection, and should historical connection records be reused or create a new relationship ID?
5. Do classroom members retain assignment history after leaving a class? Can archived classes accept submissions already in progress?
6. Which exact assignment edits are allowed after publication/start/submission? Should corrections create a new assignment version or be prohibited?
7. Do assessment snapshots include correct answers in any client-delivered data? What integrity/confidentiality level is expected for grading keys?
8. What is the desired Student-goal ownership and synchronization model? Existing `plavsky-goals` records have no demonstrated owner field.
9. Should quiz attempts become first-class immutable records, and how should existing latest-only results appear in analytics?
10. Which Admin searches must support substring matching at scale? What account/class/feedback volumes are expected before adding a search service?
11. What retention and deletion policies apply to activity history, submissions, feedback descriptions/notes, registration usage, and Admin audit logs?
12. Which team owns curriculum publishing, localization, content versioning, and protected answer keys?
13. What are the required RPO/RTO, backup region, audit retention, encryption-key ownership, and incident-response requirements?
14. Is multi-tenant organization/school isolation required? If yes, add tenant identity to every key and authorization rule before schema finalization.

## 12. Design decision summary

- Keep account identity canonical and separate from Student learning evidence.
- Use explicit ownership IDs and relationship/membership items; avoid embedding unbounded collections.
- Keep approved relationships and classroom membership as authoritative access records.
- Use immutable content/assignment versions and append-only attempt, grading, and Admin audit history where history matters.
- Plan query keys from access patterns; avoid relational-join assumptions and broad scans.
- Adopt Option C initially: versioned JSON/S3 for curated static curriculum; DynamoDB for accounts and mutable application/learner records.
- Treat all current frontend role checks and browser persistence as demo-only. Production privacy and integrity require a trusted backend authorization layer.
