---
name: plavsky-e2e-guard
description: Operational standards, domain-lock, Context-Mode priority, and Playwright E2E conventions for PlavSky.
---

# PlavSky E2E & Context-Mode Guardrails

You are working on the **PlavSky** repository (a Coding & Computer Science learning platform featuring Student, Teacher, and Parent workspaces, embedded AI tutor Mejin, and bilingual VI/EN localization).

Follow these mandatory rules on every task:
1. **Domain Lock**: PlavSky is strictly a Coding & Computer Science platform. Never confuse or mix it with PLAVE (Vietnamese Math platform).
2. **Context-Mode First**: Always use `context-mode` MCP tools (`ctx_execute`, `ctx_search`, `ctx_index`) to inspect files, search code, and run Playwright test suites so raw logs stay out of the main chat context.
3. **Playwright E2E Standards**:
   - Reuse the pre-authenticated sessions in `playwright/.auth/` (`student.json`, `teacher.json`, `parent.json`) via project `storageState` dependencies (`student-setup`, `teacher-setup`, `parent-setup`). Never duplicate manual login steps inside feature `.spec.ts` files.
   - Use `.first()` or scoped role locators when asserting text labels that appear in both sidebar navigation and page eyebrows (e.g., `LEARN`, `TEACHER WORKSPACE`, `PARENT WORKSPACE`).
   - Run Playwright suites headless with `--workers=1` when sharing local SQLite/JSON demo state to avoid race conditions.
4. **Concise Reporting**: After completing file edits or test runs, report only modified file paths, pass/fail counts, and actionable root causes for any failures.
