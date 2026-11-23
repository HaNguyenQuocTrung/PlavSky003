# Business API and data model

The business API runs in the existing Express + SQLite backend and is mounted at `/api`. Protected calls use `Authorization: Bearer <accessToken>`. JSON success responses use `{ "data": ..., "meta": ... }`; errors use `{ "error": { "code": ..., "message": ... } }`. Lists accept `page` (1 based) and `limit` (1–100; default 20). Dates are ISO-8601 UTC timestamps unless a frontend date-only field (`expiresOn`) is accepted.

## Database model

The schema is initialized idempotently by `initializeBusinessSchema` in `business.js` and extends the existing `users` table.

| Table | Purpose and main relationships |
| --- | --- |
| `users` | Existing auth identity plus `metadata_json` and unique nullable `student_code`. |
| `registration_codes`, `registration_code_redemptions` | Role/cohort/classroom-bound code, use limit/status/expiry, and unique user redemption records. |
| `classrooms`, `classroom_enrollments` | Teacher-owned classroom and unique student roster membership with active/removed status. |
| `learning_modules`, `learning_lessons`, `lesson_progress` | Catalog seeded from `src/data/learningData.js`, lesson steps/checks, and per-user progress. |
| `questions` | Teacher-owned question bank with choices, answer key, topic, difficulty, tags, and archive flag. |
| `assignments`, `assignment_recipients`, `assignment_questions`, `submissions` | Class assignment, optional selected-student recipient set, immutable question snapshots and points, unique per-student submission, auto score or teacher grading. |
| `goals` | User-owned or parent-created student goal, target, progress, status and dates. |
| `parent_student_links` | Pending/approved/rejected/disconnected parent relationship, keyed by parent and student. |

Foreign keys, role/status checks, unique constraints, and query indexes are created in the schema initializer. Registration redemption, bulk enrollment, and assignment creation/update use `BEGIN IMMEDIATE` transactions. Submissions retain assignment question snapshots and objective grading is committed with the submission write.

## API endpoints

### User, profile, registration codes

| Method and path | Access | DTO / result |
| --- | --- | --- |
| `GET /api/users/me` | Authenticated | `{ data: profile }` with metadata and studentCode. |
| `PATCH /api/users/me` | Authenticated | Accepts `full_name`, `avatar_url`, and object `metadata`; email/role are immutable here. |
| `POST /api/admin/registration-codes` | ADMIN | Accepts `role` (defaults to TEACHER for the current UI), `maxUses`, `expiresAt` or frontend `expiresOn`, optional `cohort` and `classroomId`. Returns the one-time code and both backend/frontend usage field names. |
| `GET /api/admin/registration-codes` | ADMIN | Filters `status`, `role`; paginated. Provides `useCount`/`usageCount` and `expiresAt`/`expiresOn` aliases. |
| `PATCH /api/admin/registration-codes/:id` | ADMIN | `status: revoked` or `expired`. |
| `POST /api/auth/redeem-code` | Authenticated | `{ code }`. Atomic role/cohort/classroom assignment; rejects expired, revoked, repeated, and exhausted codes. |

### Classroom and students

| Method and path | Access | DTO / result |
| --- | --- | --- |
| `GET /api/classrooms` | Authenticated | Admin sees all; teachers see their own; students see enrolled classes. |
| `POST /api/classrooms` | TEACHER/ADMIN | `name`, `subject`, `gradeLevel`, `description`, optional `cohort`. |
| `GET /api/classrooms/:id` | Owner/admin or enrolled student | Classroom view. |
| `PATCH /api/classrooms/:id` | Owner/admin | Partial classroom fields/status. |
| `DELETE /api/classrooms/:id` | Owner/admin | Archives the classroom. |
| `GET /api/students` | TEACHER/ADMIN | Paginated roster of students in scope. |
| `GET /api/classrooms/:id/students` | Owner/admin | Active roster. Students may view their own classroom record, not other students' personal details. |
| `POST /api/classrooms/:id/students` | Owner/admin | `{ studentId }` or `{ studentIds: [...] }` (maximum 200), idempotent enrollment. |
| `DELETE /api/classrooms/:id/students/:studentId` | Owner/admin | Marks enrollment removed. |

### Learning, questions, assignments

| Method and path | Access | DTO / result |
| --- | --- | --- |
| `GET /api/learning/modules` | Authenticated | Published modules and lesson summaries. Catalog is seeded from the existing frontend source. |
| `GET /api/learning/lessons/:id` | Authenticated | Lesson body, code, steps and check. |
| `POST /api/learning/lessons/:id/progress` | Authenticated | `{ status, progress, score? }` for the current user. |
| `POST /api/learning/lessons/:id/steps` | Authenticated | `{ stepId, answer? }`; validates known step and records completion without returning answer keys. |
| `GET /api/questions` | TEACHER/ADMIN | Filter `topic`, `subject`, `difficulty`, `type`, `tag`, `archived`; teachers see their questions. |
| `POST /api/questions` | TEACHER/ADMIN | Frontend question DTO: `type`, `question`, `choices`, `correctAnswer`, `subject`, `level`, `topic`, `difficulty`, `tags`. |
| `PATCH /api/questions/:id` | Owner/admin | Partial question update; `{ archived: boolean }` archives/restores. |
| `DELETE /api/questions/:id` | Owner/admin | Soft-archives question. |
| `POST /api/assignments` | TEACHER/ADMIN | `classroomId` or frontend `classId`; accepts `questions`/`questionSelections` snapshots, optional `studentIds` to target an enrolled subset, `startAt`/`startDate`, `dueAt`/`dueDate`, instructions, late policy and status. |
| `PATCH /api/assignments/:id` | Owner/admin | Updates assignment and question snapshots only before any submission. |
| `GET /api/assignments` | Authenticated | Admin/teacher scope; students see published assignments for enrolled classes. |
| `GET /api/assignments/:id` | Owner/admin or enrolled student | Student question view omits correct answers and explanations. |
| `POST /api/assignments/:id/submissions` | STUDENT | `{ answers: { [questionId]: answer } }`; objective items are auto-scored. |
| `GET /api/assignments/:id/submissions` | Owner/admin or submitting student | Teacher gets submissions; student only their own. |
| `POST /api/submissions/:id/grade` | Owner/admin | `{ score, feedback }`; validates score against total points. |

### Analytics, goals, parent view

| Method and path | Access | DTO / result |
| --- | --- | --- |
| `GET /api/analytics/teacher/classes` | TEACHER/ADMIN | Class roster size, assignment completion and average score. |
| `GET /api/analytics/teacher/students` | TEACHER/ADMIN | Scoped student counts, submissions and average scores. |
| `GET /api/analytics/teacher/weak-areas` | TEACHER/ADMIN | Aggregated objective-question accuracy by subject and topic. |
| `GET /api/goals` | Authenticated | Own goals; parents also see goals for approved linked children. |
| `POST /api/goals` | Authenticated | `title`, `type` (`path`, `lessons`, `quiz`), target/date; parent may specify an approved `studentId`. |
| `PATCH /api/goals/:id` | Owner or linked parent | Updates goal fields and progress/status. |
| `DELETE /api/goals/:id` | Owner | Deletes personal goal. |
| `POST /api/parent/children` | PARENT | `{ studentCode }` creates a pending link request. |
| `GET /api/users/me/parent-links` | STUDENT | Lists incoming parent-link requests. |
| `PATCH /api/users/me/parent-links/:parentId` | STUDENT | `{ status: approved | rejected }`. |
| `GET /api/parent/children` | PARENT | Approved children only. |
| `GET /api/parent/children/:studentId/overview` | Linked PARENT | Requires approved relationship; returns class activity, assignment submissions, lesson progress and goals. |

All resource routes check role and ownership/relationship at request time. The frontend currently has demo-context persistence for several screens; these endpoints provide the authenticated backend contracts and camelCase aliases for existing DTO fields, but those screens still need to be switched from local demo state to API calls to persist against this database.
