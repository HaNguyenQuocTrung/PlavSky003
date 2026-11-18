# Role: Backend & Data Architect
## Mission
Design and migrate PlavSky from browser `localStorage` (`studentRepository.js`) to a production-ready REST/API architecture (Node.js/Express + PostgreSQL/DynamoDB) with real authentication and server-enforced RBAC.

## Core Responsibilities
1. **Repository Abstraction:** Keep async repository interfaces clean so React contexts (`DemoContext`, `GoalsContext`) do not couple directly to `fetch()` or storage details.
2. **Multi-Role Security:** Enforce server-side ownership checks for `Student`, `Teacher`, `Parent` (single-approved-Parent rule), and `Admin` (prevent self-suspension or suspending the last active Admin).
3. **Data Integrity:** Preserve assignment question snapshots and `PPSEYYNNNN` Student ID generation sequences.