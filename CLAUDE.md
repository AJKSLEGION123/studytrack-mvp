# CLAUDE.md — StudyTrack Web MVP

## Stack
- Vite 6 + React 19 (modular functional components, CSS tokens, zero heavy UI bloat)
- Pure ESM domain layer (`src/domain/planner.js`, `src/domain/validation.js`) covered by `node --test`
- Client persistence via `localStorage` under a versioned key (`studytrack_mvp_tasks_v1`); stored tasks are checked on load by `restoreStoredTasks`, malformed ones are skipped, and an empty list stays empty
- Backend: Vercel Functions in `/api` (web-standard `export default { fetch(request) }`, Node.js runtime) + private Vercel Blob store via `@vercel/blob`; tasks live at `tasks/<syncCode>.json`
- Sync: anonymous code `ST-XXXX-XXXX-XXXX` from `src/domain/syncCode.js`; `localStorage` stays the offline cache; `useServerSync` loads on start (server wins if it has data) and saves the whole list 600 ms after each change

## Rules
- Deadlines are local `YYYY-MM-DDTHH:mm` strings (the `datetime-local` format). Never build them with `toISOString()`, which returns UTC.
- Tests must cover the local format with a fixed `now`, not only UTC strings ending in `Z`.
- Static styles go to `src/styles/app.css`; inline `style` only for values computed at runtime.

## Backend rules
- Handlers in `/api` stay thin: read method, query and raw body, call `server/tasksService.js`, turn `{ status, body }` into `Response.json`. No business logic in handlers.
- `server/tasksService.js` gets storage as `{ read(code), write(code, data) }`; only `server/blobStorage.js` imports `@vercel/blob`. Tests use an in-memory storage, never the real store.
- Validate on the server with the same modules as the client: `src/domain/validation.js` (`isStoredTask`, `validateTaskInput`, `normalizeTaskPayload`) and `src/domain/syncCode.js`. Never copy a rule into the server.
- Errors: 400 with a Russian message for bad input, 405 for other methods, 500 with a generic message for storage failures (details only in `console.error`).
- Secrets: the only env var is `BLOB_READ_WRITE_TOKEN`. Never commit `.env*`, never print, log or return the token; `/api/health` returns only a boolean.
- Check `@vercel/blob` options against the installed typings (`node_modules/@vercel/blob/dist/index.d.ts`), not from memory.

## Verification Gate
Before every commit or deploy:
1. `npm test` — all unit tests pass (planner, validation, storage, demo data, sync code, tasks service, API handlers, API client).
2. `npm run build` — production Vite bundle builds with 0 warnings/errors.
3. `git diff --cached` shows no `.env*`, tokens, or IDE clutter.
