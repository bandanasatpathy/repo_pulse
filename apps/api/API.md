# RepoPulse API

To analyze a public GitHub repository, enter `https://github.com/owner/repo` in the dashboard's Project folder field or send that URL as `projectPath`. Git must be installed on the API host. RepoPulse scans a temporary shallow checkout of the default branch. Local folder restrictions still apply to local requests. Private repositories and deployed website URLs are outside this feature's scope.

Start from the repository root with `npm run dev:api`. Default base URL: `http://localhost:4000`.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /health | Service health |
| POST | /api/v1/analyses | Analyze a local project and save its report |
| GET | /api/v1/analyses | List report summaries, newest first |
| GET | /api/v1/analyses/:id | Read a full report |

POST body:

```json
{ "projectPath": "C:/Users/VICTUS/Documents/repopulse" }
```

POST returns HTTP 202 with `{ "data": { "id": "...", "status": "queued", ... } }` and a Location header. Poll GET /api/v1/analyses/:id to follow queued → running → completed or failed. Completed jobs include a `report` containing detected metadata, findings with evidence and recommendations, and severity totals. Failed jobs include an `error` message.

Errors use `{ "error": { "code": "...", "message": "..." } }`: 400 for invalid input, 404 for an unknown report, 429 for a full queue, and 500 for unexpected failures. Invalid project paths become failed background jobs.

## MVP structure and limitations

Routes validate HTTP input, the queue schedules child processes, analyzers inspect manifests, and SQLite stores job history. Use Node 24 or later. DATABASE_PATH overrides the default data/repopulse.sqlite path, relative to the API working directory. Database files are excluded from git.

One worker runs at a time, with at most 20 pending scans and a 30 second deadline per scan. Restarting preserves history and marks interrupted jobs failed so they can be resubmitted. This queue is designed for one API process.

Checks cover missing scripts, dependency hygiene, published npm advisories matched against resolved versions, and newer releases. Lockfiles supported: npm (including legacy nested dependencies), pnpm package entries, Yarn Classic and Yarn Berry. Scoped packages are included in public registry requests. Bun remains unsupported. Yarn/pnpm workspace latest-version checks cover the submitted manifest; npm also covers workspace manifests recorded in its lockfile. Ambiguous multiple versions are skipped for latest-version comparisons. Registry errors and scan limits appear in report warnings. Lockfile aliases and unusual dependency protocols may be omitted. Advisory matches do not establish exploitability; review applicability before updating.

Run a live scan with `npx tsx apps/api/src/liveScan.ts .` from the repository root. This sends dependency names and resolved versions to the public npm registry.

Project paths refer to folders on the server computer. See DEPLOYMENT.md for bearer authentication, allowed project folders, job cancellation/retry, pagination, shutdown and database backups. The older POST /api/analyze endpoint is retired.
