# Troubleshooting

Messages below are the ones `src/` actually produces. Codes that are only declared are listed at the end.

## Before a review starts

| You see | Exit | Cause in `src/main.ts` |
|---|---|---|
| `Usage: npm run dev -- <owner> <repo> <pr-number>` | 1 | Fewer than three arguments |
| `PR number must be a positive integer.` | 1 | Not an integer, less than or equal to 0, or the integer's decimal form is not the original string (`1.0` becomes `1` and fails the string check) |
| `Incomplete AWS Bedrock authentication. Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and AWS_REGION.` | 1 | At least one AWS variable is set and at least one is missing |
| `Authentication required. Configure either ANTHROPIC_API_KEY or AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY + AWS_REGION.` | 1 | No Anthropic key and no AWS variables |
| `ANTHROPIC_MODEL is required. ...` | 1 | Auth passed and the model variable is empty |
| `Using Anthropic API authentication.` | — | `ANTHROPIC_API_KEY` is non-empty. Not a failure |
| `Using AWS Bedrock authentication.` | — | The AWS triple is complete and the Anthropic key is empty |

## During a review

`formatError` prints `[CODE] message`.

| Code | Retried? | Who throws it |
|---|---|---|
| `INVALID_CONFIG` | No | `reviewPullRequest` when `ANTHROPIC_MODEL` is missing |
| `VALIDATION_FAILED` | No | `safeParse` failed |
| `STRUCTURED_OUTPUT_FAILED` | No | Non-success `result`, or the iterator ended with no success payload |
| `RETRY_EXHAUSTED` | The throw is the end of retry | `withRetry` after `retryCount` retries |
| `AGENT_TIMEOUT` | No, it is outside `withRetry` | `withTimeout`, default 300000 ms |

`Code review failed: ...` is the CLI line. `Code review completed successfully.` is the success line, followed by the three report paths.

## Codes that exist and are not thrown

`MISSING_API_KEY`, `MISSING_GITHUB_TOKEN`, `PR_NOT_FOUND`, `FILE_NOT_FOUND`, `GITHUB_API_ERROR`, `RATE_LIMITED`, `AGENT_FAILED`, `UNKNOWN_ERROR`.

A missing GitHub token does not use `MISSING_GITHUB_TOKEN`. The MCP env becomes an empty string and the process continues.

## Logs

| File | When |
|---|---|
| `logs/combined.log` | info and above, including start and success |
| `logs/error.log` | error only, including `Code review failed` |
| Console | Same events, only when `NODE_ENV` is not `production` |

`LOG_LEVEL` defaults to `info`. Debug lines from `logAgentStart` and `logAgentComplete` are unused and would still be hidden at `info`.

## Reports look shorter than the JSON

That is the renderer. Markdown keeps 5 recommendations, 3 issues, 2 test gaps, and 2 refactorings per file. HTML keeps 5 recommendations and no file-level issues. Use the `.json` file for the full object.
