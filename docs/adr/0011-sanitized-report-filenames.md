# ADR 0011 — Sanitize report filenames

- Status: Accepted
- Date: 2026-12-03

## Context

`owner` and `repo` come from the command line and are embedded in a path under `reports/`.

## Decision

`src/main.ts` replaces every character outside `A-Za-z0-9._-` with `_`, then writes:

```text
reports/<safeOwner>_<safeRepo>_<prNumber>.json
reports/<safeOwner>_<safeRepo>_<prNumber>.md
reports/<safeOwner>_<safeRepo>_<prNumber>.html
```

`reports/` is created with `recursive: true`. The three writes run in `Promise.all`.

## Consequences

- `udacity` and `cd14715-simple-todo-app` need no replacement, which matches the saved filenames.
- Two different owners that sanitize to the same string would share a filename. The code does not detect that collision.
- `.gitignore` lists `reports/`, so a default commit omits the files the CLI just wrote.

## Alternatives considered

- Use the raw arguments in the path. A `../` in `owner` would be a path escape. The replacement removes slashes.
- Write only JSON. The CLI always writes three formats.
