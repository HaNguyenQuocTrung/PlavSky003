# Feature Specification — PlavSky & Mejin AI Tutor Integration
> **Architecture/status superseded (2026-12-28):** The original standalone tutor-service proxy proposal and acceptance status below are preserved as historical chronology, not the current release checklist. PlavSky now uses the centrally managed Gemini backend and Phase 1–5 contracts. See `AI_TUTOR_BACKEND_CONTRACT.md`, `backend/README.md`, and `docs/audits/PLAVSKY_DEFAULT_AI_AUDIT.md` for current behavior and staging acceptance.

> This document defines user-visible outcomes only. Technical architecture and implementation choices belong in `PLAN.md` and remain non-executable until the specification is approved.

## 1. Problem and purpose

- **Problem:** PlavSky currently presents Mejin as a local preview tutor. Learners cannot rely on a consistent, service-backed tutoring conversation across the standalone tutor page and lesson study sessions.
- **Why now:** A connected tutor can provide contextual coding guidance while keeping PlavSky focused on interactive coding and computer science learning.
- **Desired outcome:** Students can receive consistent Socratic tutoring from the Mejin page and within lessons. Teachers and Parents can use the standalone tutor for appropriate learning support, while each person's conversations remain private and service availability never blocks normal learning.

## 2. Target users and roles

| Role | Need / responsibility | In-scope access |
|---|---|---|
| Student | Ask for explanations, hints, examples, and help understanding coding concepts | Full personal Mejin page and lesson-embedded tutor for the currently open lesson; own conversations only |
| Teacher | Explore coding concepts and request explanations or examples for teaching preparation | Standalone Mejin page for personal use; no access to Student conversations or records |
| Parent | Understand coding concepts and obtain general guidance for supporting a learner | Standalone Mejin page for personal use; no access to a connected Student's conversations or records |
| Admin | Operate PlavSky under existing administrative responsibilities | No learner tutoring session or access to private Mejin conversations through this feature |

## 3. User stories

- **US-01 — Personal tutor:** As a Student, Teacher, or Parent, I want to open the Mejin page and ask coding-related questions so that I can understand concepts and make progress.
- **US-02 — Lesson guidance:** As a Student, I want to open Mejin from a lesson with that lesson's relevant context so that its guidance relates to what I am studying.
- **US-03 — Socratic help:** As a learner, I want Mejin to guide me through hints, explanations, and examples so that I can solve problems using my own understanding.
- **US-04 — Private conversations:** As a user, I want my conversation to remain associated with my own account and the relevant lesson so that another role or account cannot see it.
- **US-05 — Resilient learning:** As a user, I want a clear offline or unavailable state and useful local guidance when Mejin cannot be reached so that I can continue learning.
- **US-06 — Safe role boundaries:** As a user, I want Mejin access to follow my existing PlavSky role so that tutor access does not expose another person's learning data.

## 4. Scope

### In scope

- Provide a standalone Mejin experience at the existing Mejin page for Student, Teacher, and Parent accounts.
- Provide lesson-embedded Mejin access to Students from supported coding lessons.
- Use a consistent Socratic tutoring approach that teaches concepts without supplying direct answers to active quizzes, checks, or challenges.
- Keep conversations private to the signed-in account and the applicable lesson context.
- Show clear connection, loading, empty, offline, unavailable, and recovery states.
- Preserve normal PlavSky lesson, practice, quiz, and navigation behavior when the Gemini API is unavailable or not configured.

### Out of scope

- Changing PlavSky account roles, authentication, classroom, Parent-Student relationship, or learning-progress rules.
- Giving Teachers or Parents access to Student conversations, private learner records, or another account's tutor history.
- Giving Admin accounts access to private tutoring conversations through the user-facing tutor.
- Using Mejin as an answer key, automatic quiz solver, assessment grader, or replacement for the learner's own work.
- Expanding PlavSky beyond coding and computer science topics.
- Changing PlavSky's core learning-data ownership or persistence model.

## 5. User journey and behavior

1. An authenticated Student, Teacher, or Parent opens the Mejin page. A Student may also open Mejin from a supported lesson.
2. The tutor identifies the user's own session and, for an embedded session, the current lesson's relevant coding concepts.
3. The user enters a question or selects a suggested prompt. Mejin indicates that a response is being prepared and then displays tutoring guidance in the active conversation.
4. Mejin starts with a clarifying question or a small hint when appropriate, explains the underlying concept, and may offer a short illustrative example.
5. If the user requests a direct answer to an active quiz, knowledge check, or challenge, Mejin declines to reveal the answer and instead guides the user through the relevant reasoning.
6. The user can continue the conversation, start a new one, or leave the tutor. Conversation context remains associated with the same user and lesson when the user returns.
7. If the service is unconfigured, unreachable, times out, or returns an unusable response, the interface explains the state and offers local fallback guidance or retry. The user can continue the lesson and return to Mejin later.
8. A user who is signed out, has an unsupported role, or attempts to access another user's conversation receives a safe access-denied or sign-in state. No conversation content is disclosed.

Include empty, loading, error, offline, retry, success, and permission-denied states. A service failure must not prevent the user from navigating, reading lesson content, or completing normal PlavSky learning activities.

## 6. Business rules and constraints

- PlavSky retains exactly its established `Student`, `Teacher`, `Parent`, and `Admin` roles. This feature adds no role and does not change existing role permissions.
- Student, Teacher, and Parent may use their own standalone Mejin conversations. Only Students receive lesson-embedded tutor access.
- A Teacher or Parent must never receive a Student's conversation, lesson progress, quiz answers, or private learning data through Mejin.
- Each conversation belongs to the authenticated account that owns it. A client-provided account identifier is not sufficient proof of ownership.
- Lesson context is limited to relevant coding and computer science learning material. It must not contain another user's private data or reveal protected assessment answers.
- **Socratic tutor rule:** Mejin uses `plavsky_tutor` behavior: ask guiding questions, provide graduated hints, explain concepts, and use small illustrative examples. It must not reveal a direct answer, completed solution, or answer choice for an active quiz, lesson check, or challenge, even when explicitly requested.
- If a user shares an attempted solution, Mejin may explain an error or point out a next step while preserving the learner's opportunity to complete the work.
- Service errors, missing configuration, invalid responses, and network loss must fail safely and must not grant access or erase an existing conversation.
- The tutor's subject matter remains within programming, software development, and computer science.

## 7. Measurable acceptance criteria

- **AC-01:** Given an authenticated Student, Teacher, or Parent, when the user opens the Mejin page, then the user can start and continue a private personal tutoring conversation.
- **AC-02:** Given an authenticated Student on a supported lesson, when the Student opens the embedded tutor and asks a question, then the tutor receives context relevant to that lesson and responds within the active lesson conversation.
- **AC-03:** Given a Teacher or Parent, when that user navigates to a lesson-embedded tutor entry point or requests another account's conversation, then access is unavailable and no Student conversation or learning data is disclosed.
- **AC-04:** Given an Admin account, when the account attempts to open the user-facing Mejin tutor, then the feature denies tutoring access without exposing private conversations.
- **AC-05:** Given a request for a direct answer to an active quiz, knowledge check, or challenge, when Mejin responds, then it withholds the answer and provides a relevant hint, conceptual explanation, or guiding question.
- **AC-06:** Given two different authenticated accounts, when each opens Mejin, then neither account can retrieve or continue the other's conversations.
- **AC-07:** Given a user returns to the same account and lesson, when the user reopens that conversation, then the active conversation continues with the correct user and lesson association.
- **AC-08:** Given the Gemini API key is unconfigured, unreachable, offline, timed out, or returns an invalid response, when the user sends a message, then a clear recoverable state and local fallback guidance appear and the user can continue using PlavSky.
- **AC-09:** Given a service failure during a lesson, when the user continues learning, then lesson content, navigation, practice, and assessment interactions remain usable.
- **AC-10:** Given a user signs out or changes account, when another account signs in, then the previous account's active conversation cannot appear in the new account's tutor view.
- **AC-11:** Given any tutor conversation, when it is displayed, then user and Mejin messages are distinguishable, loading and error states are announced, and the composer remains operable by keyboard and on mobile.
- **AC-12:** Given any tutor prompt or lesson context, when it is processed, then its subject remains within coding and computer science and it does not disclose protected assessment answers.

## 8. Accessibility and responsive expectations

- Keyboard operation: the user can reach the composer, send action, suggested prompts, retry action, and conversation controls in a logical order. Enter sends only when the composer behavior communicates that action; Shift+Enter remains available for a newline where supported.
- Visible focus: every interactive control has a visible focus indicator and does not rely on color alone.
- Screen readers: the chat has a descriptive accessible name; new responses, connection failures, and loading changes are announced without repeatedly announcing the entire transcript.
- Responsive behavior: standalone and embedded tutor layouts remain usable at desktop `1440x900` and mobile `390x844`; the composer remains reachable and message content does not create page-level horizontal overflow.
- Contrast and zoom: message text, controls, status labels, and focus indicators remain legible under Graphite Studio Dark and browser zoom.
- Reduced motion: typing and transition effects respect reduced-motion preferences.

## 9. Open questions and assumptions

| ID | Question / assumption | Owner | Resolution needed by |
|---|---|---|---|
| Q-01 | Confirm when and where the tutor will be available in the production learning experience. | Product owner | Before production release |
| Q-02 | Confirm how a user's account is verified so private conversations remain private. | Security owner | Before production release |
| Q-03 | Confirm that users can continue a previous conversation and start a new one. | Project owner | Before production release |
| Q-04 | Confirm what lesson material the tutor may use and how active assessment answers are protected. | Product owner | Before production release |
| Q-05 | Confirm the local fallback's permitted scope and copy, including whether the existing local preview response behavior remains as a fallback. | Product owner | Before plan approval |

## 10. Specification sign-off

- **Author:** Agent-prepared draft for human review
- **Created:** 2026-11-19
- **Approval record:** `APPROVAL.md`
- **Specification status:** `APPROVED`; see the human decision and timestamp in `APPROVAL.md`.
