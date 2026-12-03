# ADR 0009 — Report identity is rendered from the object

- Status: Accepted
- Date: 2026-12-03

## Context

A generator that always prints one sample pull request looks correct in a demo and wrong on the next repository.

## Decision

`ReportGenerator` interpolates `pullRequest.owner`, `pullRequest.repo`, and `pullRequest.number` into Markdown, HTML, and the HTML `<title>`. JSON is `JSON.stringify` of the whole object. Tests render both PR #2 of `udacity/cd14715-simple-todo-app` and PR #37 of `example-owner/another-repository`.

## Consequences

- Identity cannot drift from the object that `safeParse` accepted, unless a template forgets a field. The tests cover the three fields in Markdown and HTML.
- Markdown and HTML still truncate lists (5 recommendations, 3 issues, 2 gaps, 2 refactorings). HTML omits per-file issues. Those limits are independent of identity.

## Alternatives considered

- Hardcode the course repository in the template. The third test exists to reject that.
- Three different generators with three copies of the identity fields. One class owns all three formats.
