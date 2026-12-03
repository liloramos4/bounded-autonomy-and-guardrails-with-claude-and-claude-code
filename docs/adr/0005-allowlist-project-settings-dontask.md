# ADR 0005 — Allowlist, project settings, and dontAsk

- Status: Accepted
- Date: 2026-12-03

## Context

An agent session that can use every SDK tool can also leave the review: shell, web, writes. A permission prompt would stop a batch review on a question.

## Decision

`query()` sets:

- `allowedTools` to `Task`, `Skill`, `Read`, `Grep`, `Glob`, `mcp__github__*`, `mcp__eslint__*`
- `settingSources` to `['project']`
- `permissionMode` to `'dontAsk'`

`tests/orchestrator.test.ts` reads `src/orchestrator.ts` and asserts those strings.

## Consequences

- Tools outside the list are denied without a human prompt, which is what the test name says.
- `Read`, `Grep`, and `Glob` remain available to the parent session. The prompt asks the model not to use them as a substitute for specialists. The allowlist does not remove them.
- Project skills load from the working directory's `.claude`, not from `PROJECT_ROOT`.

## Alternatives considered

- `permissionMode: 'default'` or a prompt mode. The code chooses `dontAsk`.
- `settingSources` including `user`. The array contains only `project`.
