# CLAUDE.md — StudyTrack Web MVP

## Stack
- Vite 6 + React 19 (modular functional components, CSS tokens, zero heavy UI bloat)
- Pure ESM domain layer (`src/domain/planner.js`, `src/domain/validation.js`) covered by `node --test`
- Client persistence via `localStorage` with schema versioning and safe fallback

## Verification Gate
Before every commit or deploy:
1. `npm test` — all unit tests for priority planner and input validation pass.
2. `npm run build` — production Vite bundle builds with 0 warnings/errors.
3. No `.env`, API secrets, or IDE clutter committed.
