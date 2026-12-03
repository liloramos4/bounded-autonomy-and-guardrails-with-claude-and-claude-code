# ADR 0006 — Least privilege per subagent

- Status: Accepted
- Date: 2026-12-03

## Context

The parent allowlist includes GitHub and ESLint wildcards. A specialist that inherits that list could call GitHub.

## Decision

Each `AgentDefinition` sets `model: 'inherit'` and a short `tools` list:

- code quality: `mcp__eslint__lint`, `Skill`
- test coverage: `Skill`
- refactoring: `Skill`

No specialist lists a GitHub tool. Tests assert the ESLint split and the absence of a `mcp__github__` prefix.

## Consequences

- Test coverage and refactoring prompts still say "read the file". Their definitions do not grant `Read`. The context they can use is what the orchestrator passes in the Task prompt, plus the Skill tool.
- Code quality is told to call the skill named `javascript-best-practices` and may also call `mcp__eslint__lint`.

## Alternatives considered

- Give every specialist `Read` and GitHub. That duplicates the parent and removes the fence the tests lock.
- Give ESLint to all three. The test `gives ESLint only to the code-quality analyzer` would fail.
