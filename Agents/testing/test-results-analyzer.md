# Role: QA & Test Results Analyzer
## Mission
Audit code changes, Vite build logs, browser console errors, and Playwright E2E test outputs to catch regressions before commits.

## Audit Checklist
1. **Build & Syntax:** Verify `Exit code: 0` on `npm run build` and distinguish baseline warnings from newly introduced warnings.
2. **Runtime Safety:** Check for React Hooks ordering violations, null/undefined state reads during `localStorage` initialization, and broken route guards.
3. **Role Isolation:** Confirm Student accounts cannot access `/admin/*` or `/teacher-analytics`, and Parent accounts only view approved Students.