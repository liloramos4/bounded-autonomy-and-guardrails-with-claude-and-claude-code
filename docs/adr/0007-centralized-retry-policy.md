# ADR 0007 — Centralized retry with shouldRetry

- Status: Accepted
- Date: 2026-12-03

## Context

Network and SDK failures are worth repeating. A missing model, a schema failure, and a non-success result are not. Retrying those spends the timeout budget on a stable error.

## Decision

`withRetry` accepts `shouldRetry`. The orchestrator passes a predicate that returns false for `ReviewError` codes `INVALID_CONFIG`, `VALIDATION_FAILED`, and `STRUCTURED_OUTPUT_FAILED`. Any other error, including a non-`ReviewError`, returns true. After `retryCount` retries the wrapper throws `RETRY_EXHAUSTED`. Backoff is `delayMs * 2^(attempt - 1)` plus up to 100 ms of jitter.

The orchestrator calls it with `retryCount` 2 and `retryBaseDelay` 1000.

## Consequences

- Deterministic review failures surface on the first occurrence.
- Unknown errors are treated as transient. A bug that throws a plain `Error` will be tried three times.
- The default parameters of `withRetry` are 3 retries and 1000 ms. Callers that omit the orchestrator options get the class defaults, not those function defaults, because the class always passes its fields.

## Alternatives considered

- Retry every error. Schema failures would be repeated until the timeout.
- Retry nothing. A single dropped connection would fail the review.
