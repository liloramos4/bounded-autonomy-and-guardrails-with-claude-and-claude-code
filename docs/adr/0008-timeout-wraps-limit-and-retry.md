# ADR 0008 — Global timeout wraps rate limiting and retries

- Status: Accepted
- Date: 2026-12-03

## Context

Retries and rate-limit waits can extend a review without an upper bound if each layer has its own clock and the outer call does not.

## Decision

`reviewPullRequest` calls `withTimeout` around `withRateLimit` around `withRetry` around `performReview`. The default timeout is 300000 ms. `withTimeout` uses `Promise.race` against `setTimeout` and rejects with `AGENT_TIMEOUT`.

## Consequences

- Rate-limit sleep and backoff both consume the same 300000 ms.
- The timer is not cleared on success. The losing `query()` promise is not aborted. A timeout does not prove the SDK call has stopped.
- `AGENT_TIMEOUT` is not in the deterministic set, and it does not need to be: it is raised outside `withRetry`.

## Alternatives considered

- Put the timeout inside `performReview` only. Retries could then multiply the timeout.
- AbortController. It is not used. See Future directions in `ARCHITECTURE.md`.
