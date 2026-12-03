# ADR 0003 — GitHub and ESLint through MCP

- Status: Accepted
- Date: 2026-12-03

## Context

The review needs pull-request metadata and, for code quality, a linter. This repository does not import a GitHub REST client or ESLint as a library.

## Decision

`mcpServersConfig` starts two stdio servers with `npx`:

- `github`: `@modelcontextprotocol/server-github`, env `GITHUB_PERSONAL_ACCESS_TOKEN` set from `GITHUB_TOKEN` or `''`.
- `eslint`: `@eslint/mcp@latest`, empty env.

The orchestrator prompt names `mcp__github__get_pull_request` and `mcp__github__get_pull_request_files`. The code-quality agent names `mcp__eslint__lint`. The parent allowlist is `mcp__github__*` and `mcp__eslint__*`.

## Consequences

- `npx -y` can download those packages when a review runs. The unit tests do not start the servers.
- An empty GitHub token is valid configuration. `.env.example` calls the token recommended, not required.
- The prompt forbids Bash, WebFetch, and Glob as substitutes for the GitHub tools.

## Alternatives considered

- Call `api.github.com` with `fetch` from `main.ts`. That would put GitHub credentials and pagination in this process.
- Shell out to `gh`. The prompt explicitly rules general-purpose tools out of pull-request retrieval.
