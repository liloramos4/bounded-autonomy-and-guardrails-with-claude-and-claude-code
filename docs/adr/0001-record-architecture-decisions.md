# ADR 0001 — Record architecture decisions

- Status: Accepted
- Date: 2026-12-03

## Context

The review system encodes several choices that are easy to "simplify" later: which tools exist, which errors retry, and who is allowed to call GitHub. Those choices are spread across `src/orchestrator.ts`, `src/agents/`, and `src/prompts/`.

## Decision

Keep one decision record per choice, in `docs/adr/`, using context, decision, consequences, and alternatives. The records describe the code as it is. They do not add behavior.

## Consequences

- A change to the allowlist or the retry set should update the matching ADR in the same change.
- The records can lag the code if nobody updates them. The code remains the source of truth.

## Alternatives considered

- Leave the decisions only in comments. Comments in `src/utils/index.ts` are already stale relative to the exports.
- Put every decision only in `ARCHITECTURE.md`. That file links here so a single decision can be cited on its own.
