# Bounded Autonomy and Guardrails

A pull-request review is conducted by one orchestrator and three specialists. The orchestrator fetches the change. The specialists judge it. Zod decides whether the judgment is allowed to become a report.

This repository is the Accenture / Udacity implementation of that idea for Claude and Claude Code: a local Node.js command-line tool that reviews one GitHub pull request and writes JSON, Markdown, and HTML. The orchestrator is not allowed to invent the specialist findings. The runtime is not allowed to call a tool that was not named in advance.

> **Note.** Numbers below come from `npm run lint`, `npm run build`, `npm test` in this workspace (Node v22.23.5) and from the three files in `reports/`. They are measurements of those runs, not a benchmark.

![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6)
![Node](https://img.shields.io/badge/Node->=18%20%7C%20verified%2022.23.5-339933)
![Tests](https://img.shields.io/badge/tests-41%20passed-2ea44f)

## In one picture

What this shows: one command, three specialists, three files on disk.

How to read it: left to right is time. The green band is this process. The grey band is a child process started with `npx`. Sky is the model call. The orchestrator conducts; it does not grade the code itself.

```mermaid
flowchart LR
    classDef local fill:#14532d,stroke:#86efac,color:#f0fdf4
    classDef model fill:#1e3a5f,stroke:#93c5fd,color:#f8fafc
    classDef child fill:#3f3f46,stroke:#d4d4d8,color:#fafafa

    CLI["CLI main.ts"] --> WRAP["timeout, then rate slot, then retry"]
    WRAP --> Q["query()"]
    Q --> GH["GitHub MCP over stdio"]
    Q --> TASK["Task, three times"]
    TASK --> QA["code-quality-analyzer"]
    TASK --> TC["test-coverage-analyzer"]
    TASK --> RF["refactoring-suggester"]
    QA --> SK["Skill javascript-best-practices"]
    QA --> ES["ESLint MCP"]
    Q --> PARSE["ReviewReportSchema.safeParse"]
    PARSE --> OUT["reports/*.json .md .html"]

    class CLI,WRAP,PARSE,OUT local
    class Q,TASK,QA,TC,RF,SK model
    class GH,ES child
```

## Why it is interesting

| Idea | Where it is enforced | What fails closed |
|---|---|---|
| Orchestrator-workers | `src/orchestrator.ts` registers exactly three agents and the prompt requires `Task` for each | A review that skips a specialist is instructed to fail instead of returning an empty report |
| MCP, not a hand-rolled GitHub client | `src/config/mcp.config.ts` starts GitHub and ESLint with `npx` over stdio | The prompt forbids Bash, WebFetch, and Glob as substitutes for GitHub MCP |
| One project Skill | `.claude/skills/javascript-best-practices/SKILL.md`, loaded because `settingSources` is `['project']` | The code-quality prompt names that skill and says findings are evidence, not a license to invent issues |
| Structured output | Zod schemas become JSON Schema with `$refStrategy: 'root'`, then `safeParse` runs again | Invalid output throws `VALIDATION_FAILED` and is not retried |
| Bounded autonomy | `allowedTools` plus `permissionMode: 'dontAsk'` | A tool outside the allowlist is denied instead of prompting a human |
| Least privilege | Each `AgentDefinition.tools` array | Only the code-quality specialist may call `mcp__eslint__lint`. None of the three may call GitHub |

## Quick start

Prerequisites: Node.js 18 or newer (`package.json` `engines`). This workspace verified Node v22.23.5, TypeScript 5.9.3, `@anthropic-ai/claude-agent-sdk` 0.1.56, Zod 3.25.76, Vitest 4.0.16.

```bash
npm install
```

Copy `.env.example` and set the names it documents. Do not commit `.env` (it is gitignored).

| Name | Role in this repository |
|---|---|
| `ANTHROPIC_API_KEY` | One of the two accepted authentication paths. `src/main.ts` treats a non-empty value as Anthropic API auth. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` | The other path. All three must be set together. A partial set is rejected before any review starts. These names are checked in code; they are not listed in `.env.example`. |
| `ANTHROPIC_MODEL` | Required. The orchestrator also refuses to start without it (`INVALID_CONFIG`). `.env.example` shows `claude-sonnet-4-5-20250929` and mentions `claude-haiku-4-5-20251001`. |
| `GITHUB_TOKEN` | Optional. Mapped to `GITHUB_PERSONAL_ACCESS_TOKEN` for the GitHub MCP server. `.env.example` says scopes `repo` and `read:org`. |
| `LOG_LEVEL` | Optional. Winston level, default `info`. |
| `PROJECT_ROOT` | Named in `.env.example` as the directory that contains `.claude/skills/`. No file under `src/` reads it. Skills are loaded from the process working directory via `settingSources: ['project']`. |
| `ANTHROPIC_BASE_URL` | Mentioned in a comment in `.env.example`. No file under `src/` reads it. |
| `NODE_ENV` | If it is exactly `production`, the logger does not add the colorized console transport. |

Run the review that produced the first saved report:

```bash
npm run dev -- udacity cd14715-simple-todo-app 1
```

On success the process prints `Code review completed successfully.` and three paths:

```text
reports/udacity_cd14715-simple-todo-app_1.json
reports/udacity_cd14715-simple-todo-app_1.md
reports/udacity_cd14715-simple-todo-app_1.html
```

Owner and repository are sanitized for the filename: any character outside `A-Z a-z 0-9 . _ -` becomes `_`. A missing argument, a non-positive or non-integer PR number, missing auth, incomplete AWS credentials, or a missing model sets `process.exitCode` to `1` and returns before `query()`. A thrown review error is printed as `[CODE] message`.

> **Note.** `npm run dev` calls the model and GitHub. `npm test` does not. The unit suite is the offline gate.

## Real results

Three saved reviews of `udacity/cd14715-simple-todo-app`. The `summary` object is what the model wrote into the report. This repository does not recompute those totals after `safeParse`.

| PR | File reviewed | Score | Critical issues | High-priority tests | Refactorings | Recommendations | Report duration |
|---:|---|---:|---:|---:|---:|---:|---:|
| [1](reports/udacity_cd14715-simple-todo-app_1.md) | `fixtures/clean-code.ts` | 82 | 0 | 7 | 7 | 13 | 15000 ms |
| [2](reports/udacity_cd14715-simple-todo-app_2.md) | `src/todo.ts` | 15 | 3 | 15 | 5 | 7 | 15000 ms |
| [3](reports/udacity_cd14715-simple-todo-app_3.md) | `src/premium.ts` | 24 | 7 | 7 | 10 | 15 | 45000 ms |

Same artifacts: [PR 1 JSON](reports/udacity_cd14715-simple-todo-app_1.json) / [HTML](reports/udacity_cd14715-simple-todo-app_1.html), [PR 2 JSON](reports/udacity_cd14715-simple-todo-app_2.json) / [HTML](reports/udacity_cd14715-simple-todo-app_2.html), [PR 3 JSON](reports/udacity_cd14715-simple-todo-app_3.json) / [HTML](reports/udacity_cd14715-simple-todo-app_3.html).

What this shows: the score the report claims for each pull request.

How to read it: the vertical axis is `summary.overallScore` as stored. It is not an independently recomputed average.

```mermaid
xychart-beta
    title "Stored overallScore"
    x-axis ["PR 1", "PR 2", "PR 3"]
    y-axis "score" 0 --> 100
    bar [82, 15, 24]
```

PR 1 is a clean fixture: no critical issues, score 82, and the only reviewed file is `fixtures/clean-code.ts`. PR 2 drops to 15 with 3 critical issues on `src/todo.ts`, three of them categorized `security` when the issue array is counted. PR 3 scores 24 on `src/premium.ts` and declares 7 critical issues. Every file in these three reports has `hasTests: false` and `coverageEstimate: 0`.

> **Note.** Counting the nested arrays does not always reproduce `summary`. For PR 3 the issue array contains 5 critical items while `summary.criticalIssues` is 7, and the suggestion array contains 8 items while `summary.refactoringOpportunities` is 10. The prompt tells the model to calculate the summary. No TypeScript reducer checks it. Treat `summary` as the model's ledger and the arrays as the findings.

<details>
<summary>Issue severities counted from the arrays, not from summary</summary>

| PR | critical | high | medium | low | info |
|---:|---:|---:|---:|---:|---:|
| 1 | 0 | 0 | 2 | 3 | 1 |
| 2 | 3 | 5 | 4 | 2 | 0 |
| 3 | 5 | 5 | 6 | 0 | 0 |

</details>

## How it works in 5 steps

1. `src/main.ts` checks the three arguments, then authentication, then `ANTHROPIC_MODEL`.
2. `CodeReviewOrchestrator.reviewPullRequest` logs the start and enters `withTimeout` → `withRateLimit` → `withRetry` → `performReview`.
3. `query()` runs with the three agents, the allowlist, `dontAsk`, project settings, a JSON Schema, `maxTurns: 20`, and both MCP servers.
4. The prompt requires `mcp__github__get_pull_request`, `mcp__github__get_pull_request_files`, then one `Task` call to each specialist. The result must be a `ReviewReport`.
5. `safeParse` accepts it or throws. `ReportGenerator` writes the three files. Success logs the score and the wall-clock duration of the wrapper, which is a different number from `metadata.duration` inside the report.

## Project map

```text
enterprise-multi-agent-code-review-ivo-sanchez/
├── src/main.ts                 CLI, auth, filenames, exit code
├── src/orchestrator.ts         query() options and the wrapper stack
├── src/agents/                 three AgentDefinitions
├── src/prompts/                orchestrator contract and specialist prompts
├── src/config/mcp.config.ts    GitHub and ESLint stdio servers
├── src/types/                  Zod schemas and JSON Schema exports
├── src/utils/                  errors, rate limit, reports, logger
├── tests/                      41 offline tests
├── .claude/skills/             javascript-best-practices only
├── reports/                    three saved reviews, gitignored
├── docs/adr/                   why the contracts exist
├── docs/guides/                a walkthrough, an extension guide, troubleshooting
├── ARCHITECTURE.md             the full mental model
├── .env.example                variable names, no secrets
└── package.json                scripts and dependency ranges
```

`reports/` and `logs/` are listed in `.gitignore`. The three reports are in this tree because they are the evidence. A normal `git add` will not pick them up unless they are added explicitly.

## Quality gates

Verified here on 3 December 2026 (Europe/Madrid is the author's zone; the commands ran in UTC):

| Command | What it actually runs | Result |
|---|---|---|
| `npm run lint` | `tsc --noEmit` | exit 0 |
| `npm run build` | `tsc` | exit 0, emits `dist/` |
| `npm test` | `vitest run` 4.0.16 | 5 files, 41 tests passed, 472 ms |

| File | Tests | What they pin |
|---|---:|---|
| `tests/schemas.test.ts` | 11 | Enums, 0..100 bounds, empty arrays, a full report, a missing-field rejection, a non-empty JSON Schema |
| `tests/orchestrator.test.ts` | 13 | `inherit` + `Skill`, no GitHub tools on specialists, ESLint only on code quality, stdio MCP, no hardcoded token, prompt contract, allowlist, `settingSources`, `dontAsk` |
| `tests/error-handler.test.ts` | 7 | Success, retry, retry count, `shouldRetry` false, `RETRY_EXHAUSTED`, timeout success, `AGENT_TIMEOUT` |
| `tests/rate-limiter.test.ts` | 7 | Empty status, custom limits, acquire/release, token budget, concurrency, `withRateLimit` releases on success and on throw |
| `tests/report-generator.test.ts` | 3 | Owner, repo, and PR number are rendered, including a case that is not PR #2 |

The comment in `tests/orchestrator.test.ts` says a live call (`npm run dev -- octocat Hello-World 1`) stays outside the unit suite.

## Guardrails and security

- The allowlist is `Task`, `Skill`, `Read`, `Grep`, `Glob`, `mcp__github__*`, `mcp__eslint__*`.
- `permissionMode: 'dontAsk'` denies anything else instead of asking.
- Specialists do not receive GitHub tools. Only code quality receives `mcp__eslint__lint`.
- `settingSources: ['project']` is how the project Skill becomes invocable. The prompt tells the code-quality specialist to pass the name `javascript-best-practices` to the `Skill` tool.
- Prompts forbid fabricated paths, line numbers, tests, and recommendations that the specialists did not return.
- `safeParse` is the last gate before a report is written.
- `GITHUB_TOKEN` is read from the environment at MCP config evaluation time and forwarded under the name the GitHub server expects. The test `does not hardcode a GitHub token` checks that the value is `process.env.GITHUB_TOKEN || ''`.
- `.env` is gitignored. This documentation does not quote secret values.

## Known limitations

- `withTimeout` uses `Promise.race`. The timer is not cleared, and the code does not pass an `AbortController` into `query()`. A timed-out review can leave the SDK generator running.
- `summary` totals in the saved reports are not recomputed from `fileReviews`. They sometimes disagree with a direct count of the arrays.
- `metadata.duration` is a field the prompt tells the model to fill, including the words "estimate if needed". The logger's duration is `Date.now()` around the wrapper and is not copied into the JSON report by code.
- `logAgentStart` and `logAgentComplete` are defined and never called.
- `PROJECT_ROOT` is not read by `src/`.
- The skills README still asks for additional skills. The tree contains only `javascript-best-practices`.
- Markdown and HTML reports truncate: at most 5 recommendations, 3 issues, 2 test gaps, and 2 refactorings per file. HTML does not render the file-level issue lists at all. JSON is the full object.
- Several `ErrorCodes` are declared and never thrown by this source. See [Troubleshooting](docs/guides/troubleshooting.md).

## Future directions

Not current behavior. Each item is tied to a limitation above.

- Cancel the SDK generator when `AGENT_TIMEOUT` fires, instead of only rejecting the race.
- Recompute `summary` in code and fail `VALIDATION_FAILED` when it disagrees with the arrays.
- Call `logAgentStart` / `logAgentComplete`, or delete them.
- Read `PROJECT_ROOT` if skills must load from somewhere other than the process working directory.
- Add the skills the course README names only if a specialist prompt is updated to call them.
- Teach the HTML renderer to show the same file detail the Markdown renderer shows.
- Put the live `npm run dev` path behind a recorded fixture so the unit suite can replay a review without a key.

## Documentation map

| If you want | Read |
|---|---|
| The mental model, diagrams, and failure behavior | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Why a decision was made | [docs/adr/](docs/adr/0001-record-architecture-decisions.md) |
| One pull request, step by step | [Follow a pull request](docs/guides/follow-a-pull-request.md) |
| How to add a fourth specialist | [Add a specialist](docs/guides/add-a-specialist.md) |
| What an error code means | [Troubleshooting](docs/guides/troubleshooting.md) |
