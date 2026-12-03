# Follow a pull request

This is the path of `npm run dev -- udacity cd14715-simple-todo-app 1`, using only what the source and the saved report show.

## 1. The command becomes three strings

`process.argv.slice(2)` is `udacity`, `cd14715-simple-todo-app`, and `1`. The third value parses as the integer 1, and `String(1)` is still `"1"`, so the integer check passes.

## 2. Authentication is a boolean gate

The process needs a non-empty `ANTHROPIC_API_KEY`, or all three of `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_REGION`. Then it needs `ANTHROPIC_MODEL`. None of those values are printed.

## 3. The wrappers open

`logReviewStart` writes owner, repo, and PR number. `withTimeout` starts a 300000 ms race. `withRateLimit` estimates 5000 tokens and either takes a slot or waits. `withRetry` will call `performReview` up to three times if the error is retryable.

## 4. One query, two GitHub tools, three Tasks

The prompt is built with owner `udacity`, repo `cd14715-simple-todo-app`, and number `1`. It tells the model to call `mcp__github__get_pull_request` and `mcp__github__get_pull_request_files`, then `Task` for `code-quality-analyzer`, `test-coverage-analyzer`, and `refactoring-suggester`.

The saved report's only file is `fixtures/clean-code.ts`. Its quality score is 82. It records no critical issues, `hasTests: false`, and `coverageEstimate: 0`. The summary says 7 high-priority tests and 7 refactoring opportunities. Counting the arrays finds 11 untested paths at critical or high priority (6 + 5) and 7 suggestions. The summary is the model's ledger.

## 5. The schema is the door

A success message with `structured_output` is passed to `ReviewReportSchema.safeParse`. The saved JSON is a value that passed that schema on the day it was written. This repository does not store the SDK transcript.

## 6. Three files, one object

`ReportGenerator` writes:

- [reports/udacity_cd14715-simple-todo-app_1.json](../../reports/udacity_cd14715-simple-todo-app_1.json) — the full object
- [reports/udacity_cd14715-simple-todo-app_1.md](../../reports/udacity_cd14715-simple-todo-app_1.md) — identity, summary, at most 5 recommendations, and a truncated file section
- [reports/udacity_cd14715-simple-todo-app_1.html](../../reports/udacity_cd14715-simple-todo-app_1.html) — identity, five summary tiles, at most 5 recommendations, no per-file issues

PR 2 (`src/todo.ts`, score 15) and PR 3 (`src/premium.ts`, score 24) follow the same code path. Their summaries and array counts are in [ARCHITECTURE.md](../../ARCHITECTURE.md) section 15.
