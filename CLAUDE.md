# CLAUDE.md — StudyTrack Web MVP

## Stack
- Vite 6 + React 19 (modular functional components, CSS tokens, zero heavy UI bloat)
- Pure ESM domain layer (`src/domain/planner.js`, `src/domain/validation.js`) covered by `node --test`
- Client persistence via `localStorage` under a versioned key (`studytrack_mvp_tasks_v1`); stored tasks are checked on load by `restoreStoredTasks`, malformed ones are skipped, and an empty list stays empty

## Rules
- Deadlines are local `YYYY-MM-DDTHH:mm` strings (the `datetime-local` format). Never build them with `toISOString()`, which returns UTC.
- Tests must cover the local format with a fixed `now`, not only UTC strings ending in `Z`.
- Static styles go to `src/styles/app.css`; inline `style` only for values computed at runtime.

## Verification Gate
Before every commit or deploy:
1. `npm test` — all unit tests for the planner, validation, storage and demo data pass.
2. `npm run build` — production Vite bundle builds with 0 warnings/errors.
3. No `.env`, API secrets, or IDE clutter committed.
