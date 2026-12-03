# ADR 0002 — Orchestrator-workers through Task

- Status: Accepted
- Date: 2026-12-03

## Context

A single prompt can both fetch a pull request and invent a review. The course shape, and the implementation, separate conducting from judging.

## Decision

Register exactly three subagents: `code-quality-analyzer`, `test-coverage-analyzer`, and `refactoring-suggester`. `buildOrchestratorPrompt` requires the `Task` tool for each of them, exactly once, and forbids the orchestrator from doing that analysis itself. `query()` receives them on `options.agents`.

## Consequences

- A run that cannot invoke a specialist is instructed to fail rather than return an empty `ReviewReport`.
- The same prompt also says to aggregate partial results if an agent fails partially. Both sentences are present. TypeScript does not choose between them.
- Adding a fourth specialist is incomplete until the map, the prompt, and the schema agree. See [Add a specialist](../guides/add-a-specialist.md).

## Alternatives considered

- One agent with three headings in a single prompt. That collapses the tool boundaries in `src/agents/*.ts`.
- A TypeScript `Promise.all` that calls the SDK three times. The code does not do that. Delegation is a model-side `Task` call inside one `query()`.
