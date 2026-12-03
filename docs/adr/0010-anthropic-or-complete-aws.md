# ADR 0010 — Anthropic or a complete AWS credential set

- Status: Accepted
- Date: 2026-12-03

## Context

The CLI must refuse to start a review when the process cannot authenticate, and it must not treat a half-configured AWS environment as success.

## Decision

`src/main.ts` checks `ANTHROPIC_API_KEY`. If it is non-empty, the process logs `Using Anthropic API authentication.` Otherwise it requires all of `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_REGION`. Any non-empty subset without the full set logs the incomplete-AWS sentence and sets exit code 1. Neither path, and no path at all, proceeds to the model check only after this gate. The model check is separate and always required.

## Consequences

- AWS variable names are enforced in code and are absent from `.env.example`.
- The repository does not construct a Bedrock client. It only checks that the three variables are present and then logs which path it chose.
- `ErrorCodes.MISSING_API_KEY` is not used for this gate. The CLI uses plain text.

## Alternatives considered

- Require `ANTHROPIC_API_KEY` only. The AWS branch would be dead.
- Accept any one AWS variable. The code treats that as incomplete on purpose.
