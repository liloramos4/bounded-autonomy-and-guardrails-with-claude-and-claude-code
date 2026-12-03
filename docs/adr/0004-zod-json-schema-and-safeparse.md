# ADR 0004 — Zod, JSON Schema, and safeParse

- Status: Accepted
- Date: 2026-12-03

## Context

The SDK can be asked for JSON. A model can still return a shape that only looks like a `ReviewReport`.

## Decision

Define the report and the three specialist results as Zod objects. Convert them with `zodToJsonSchema` and `$refStrategy: 'root'`. Pass `ReviewReportJSONSchema` as `outputFormat.schema`. When a success message carries `structured_output`, run `ReviewReportSchema.safeParse`. Failure throws `VALIDATION_FAILED`.

## Consequences

- The SDK and this process do not share a single parser. The second parse is intentional.
- Bounds that Zod does not declare are not enforced. Summary integers have no min or max. Saved reports can disagree with their own arrays and still parse.
- Specialist JSON Schemas are exported and are not passed to `query()` themselves. Only the report schema is.

## Alternatives considered

- Trust `structured_output` without `safeParse`. A bad payload would be written by `ReportGenerator`.
- Validate only the three specialist objects and assemble the report in TypeScript. The code assigns assembly to the model and validates the aggregate.
