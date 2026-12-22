# CLAUDE.md — StudyTrack

React 19 + Vite 6 on the client, one Hono app on Vercel Functions, Postgres (Neon in production, PGlite in dev and tests). Plain JavaScript, ESM. README.md describes the features and the API.

## Boundaries
- `src/domain/` is pure: no React, no DOM, no network. The server imports the same modules; never copy a rule into `server/`.
- `createApp({ db, push, telegram, now })` gets every external dependency as an argument. Only `server/production.js` reads `process.env`.
- UI components change data only through `usePlanner()` actions (`src/state/plannerActions.js`). `plannerStore.js` owns localStorage, the outbox and the network.
- Routes live in `server/routes/`. Wrong input throws `HttpError(400, "<message in Russian>")`.

## Data rules
- A deadline is a local `YYYY-MM-DDTHH:mm` string. Never build it with `toISOString()`: that is UTC. The time zone is in `users.time_zone`.
- Every query on user data filters by `user_id`. Values go into SQL only as parameters.
- `POST /planner/changes` must stay safe to repeat: the client resends a batch when the answer is lost.
- A changed record is sent with `changed: [fields]`, and the server updates only those fields. A new record has no `changed`. A new field must be added to `TASK_COLUMN_BY_FIELD` in `server/plannerStore.js`, otherwise its edits are rejected.
- The database changes only through a new file in `server/db/migrations/`. Never edit an applied one. Migrations run before the new code goes live, so the old code must still work with the new schema.
- Never log or return a password, a token or an email. `api/cron/reminders.js` must stay without a route.

## Interface
- Text is Russian, sentence case. An error says what to do. Undo in a toast instead of a confirmation, except for irreversible actions.
- The CSP forbids inline scripts and styles in HTML. React `style` is fine for values computed at runtime.
- Colours come from `src/styles/tokens.css`, both themes. A new colour needs a light and a dark value with a 4.5:1 contrast for text.
- Every control works from the keyboard and has a name; `e2e/accessibility.spec.js` checks each screen with axe.

## Before every commit
1. `npm test`
2. `npm run e2e` (builds the app and serves it with the production headers)
3. `git diff --cached` has no `.env*`, tokens or keys
