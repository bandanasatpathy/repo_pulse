# Running the backend

Requires Node 24+. Install with `npm ci` at repository root. Start one API instance with `npm run dev:api` for local development.

For a compiled production build, from apps/api run `npx tsc`, then set NODE_ENV=production, API_KEY, PROJECTS_ROOT, DATABASE_PATH, and WEB_ORIGIN in the hosting environment and run `node dist/server.js`. HOST defaults to 127.0.0.1; set it explicitly for container hosting. Use HTTPS at your reverse proxy. The example environment file documents settings but is not automatically loaded.

All /api endpoints require `Authorization: Bearer <API_KEY>` when API_KEY is set. Production startup requires both API_KEY and PROJECTS_ROOT. This MVP uses one operator key; it does not provide separate user accounts or tenant isolation. The current development dashboard does not attach a bearer token; use an API client for authenticated deployments until sign-in integration is added.

PROJECTS_ROOT limits accepted paths after resolving symlinks. Run under a service account with read access only to the intended project folders. The scanner reads source files and lockfiles and does not run project scripts. Public registry checks transmit dependency names and versions.

SQLite stores reports in DATABASE_PATH, default data/repopulse.sqlite relative to the API working directory. Use a persistent writable volume. Run one API instance against this database; queue ownership is process-local. SIGINT/SIGTERM cancels pending/active jobs, kills workers and closes SQLite. Request logs include method, HTTP status and elapsed time, excluding tokens and project paths.

## Backup and restore

From apps/api, with DATABASE_PATH set if needed:

```sh
npx tsx src/backup.ts /existing/backup-directory/repopulse-backup.sqlite
```

The SQLite backup API creates a consistent copy including committed WAL data. Choose a new destination filename. Schedule this command using your hosting system and retain copies outside the host. To restore, stop the API and replace the database with the backup; preserve the old database and its WAL/SHM files separately before replacement.

## Job endpoints

- POST /api/v1/analyses/:id/cancel cancels queued or running work.
- POST /api/v1/analyses/:id/retry creates a new job from failed/cancelled work, rechecking folder access.
- GET /api/v1/analyses?limit=20&offset=0 pages through history (limit up to 100).

The former /api/analyze synchronous endpoint has been retired. Use the versioned asynchronous endpoints.

## Source coverage

Text heuristics detect eval calls and files over 500 lines, with file/line references where applicable. These can match comments or strings and require manual review. Traversal excludes symlinks and common generated directories and is limited to 200 source files, 2 MB, 100 KB per file and depth 8. Findings are not a complete security audit. npm advisory findings include lockfile locations and registry patched ranges when supplied; other formats include resolved version evidence.
