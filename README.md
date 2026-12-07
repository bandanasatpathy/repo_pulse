# RepoPulse

An evidence-based health report for JavaScript and TypeScript projects.

The goal is not to replace a developer or generate random code. The platform should identify important engineering problems, explain why they matter, and eventually verify whether an approved fix improved the project.

## Product flow

```text
Project path or repository
        ↓
Project intake and metadata detection
        ↓
Evidence collection
        ↓
Deterministic analyzers
        ↓
Prioritized findings
        ↓
Health report
        ↓
Approved fix and before/after verification
```

## Current MVP

- Accept a local project path through the API.
- Detect package manager and framework.
- Collect `package.json` evidence.
- Check for missing test and build scripts.
- Return structured findings with severity, explanation, recommendation, and evidence source.

## Planned analyzers

- Dependency health
- Security configuration
- Code quality
- Performance and bundle size
- Architecture and project structure
- LLM explanations grounded in analyzer evidence

## Repository structure

- `apps/api/src/routes` — HTTP endpoints.
- `apps/api/src/controllers` — request and response handling.
- `apps/api/src/services` — application workflow orchestration.
- `apps/api/src/analyzers` — independent project checks.
- `apps/api/src/config` — runtime configuration.
- `apps/web` — React dashboard.

## Start

```bash
npm install
npm run dev
```

The API runs on port 4000 and the web app on port 5173.
