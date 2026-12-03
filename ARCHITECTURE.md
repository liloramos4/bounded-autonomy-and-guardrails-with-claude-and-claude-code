# Architecture

The orchestrator never analyzes the code. It conducts. Three specialists judge. A schema, not the model, decides whether the judgment may be written to disk.

This document is the engineering annex for the multi-agent pull-request reviewer in this repository. The [README](README.md) is the front door. Everything named here was read from `src/`, `tests/`, `.claude/skills/`, `.env.example`, or `reports/*.json`, or was printed by `npm run lint`, `npm run build`, and `npm test` on 3 December 2026.

## 1. How to read this

| Path | Time | Stop when you can answer |
|---|---|---|
| 5-minute tour | Sections 1, 3, 4, and the happy-path sequence | Who calls whom, and what file lands on disk |
| Engineer deep dive | Sections 6 through 12 | What `query()` is configured to do, and what each wrapper changes |
| Reviewer checklist | Sections 14, 16, and 17 | Which test pins which contract, and which report numbers are stored versus counted |
| Security reviewer | Sections 5, 11, and 13 | What is allowlisted, what is denied, and where a secret is allowed to live |

**In one paragraph.** A local Node process validates a CLI request, then asks the Claude Agent SDK `query()` function to run one orchestrator prompt with three registered subagents, two stdio MCP servers, a project Skill, an explicit tool allowlist, and a JSON Schema. The first successful structured result is parsed with Zod. Three renderers write the same object. Timeout, rate limiting, and retry wrap that call in that order, outermost first.

**Words used precisely.** A *Task* is the SDK tool the prompt requires for delegation. A *subagent* is an `AgentDefinition` registered on `query()`. An *allowlist* is the `allowedTools` array. `dontAsk` is the permission mode that denies anything outside it. A *Skill* is a markdown file under `.claude/skills/` invoked by the `Skill` tool. *Structured output* is the JSON Schema result that must still survive `safeParse`.

## 2. Goals and constraints

| Quality goal | How this repository pursues it | Where it is visible |
|---|---|---|
| Findings stay attached to files | Prompts forbid invented paths and line numbers | `src/prompts/*.ts` |
| A review is one schema or it is an error | JSON Schema in, `safeParse` out | `src/types/report-types.ts`, `src/orchestrator.ts` |
| Autonomy stays inside a fence | Allowlist, `dontAsk`, per-agent `tools` | `src/orchestrator.ts`, `src/agents/*.ts` |
| Transient faults may be repeated; lies may not | `shouldRetry` rejects three deterministic codes | `reviewPullRequest` |
| The same review can be re-read | JSON, Markdown, and HTML from one object | `src/utils/report-generator.ts` |
| A reader can see start, success, and failure | Winston info/error with owner, repo, PR, score or stack | `src/utils/logger.ts` |

Constraints that are actually in the tree:

- The runtime is the Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`, package range `^0.1.55`, installed 0.1.56 in this workspace).
- The model id comes from `ANTHROPIC_MODEL`. Subagents set `model: 'inherit'`.
- GitHub and ESLint are child processes (`npx`, `stdio`), not HTTP clients written here.
- Node `>=18`, TypeScript strict, target ES2022. Tests are excluded from `tsc` (`tsconfig.json` `exclude`).
- The prompts encode the course rubric: three specialists, Task delegation, a `ReviewReport` with five sections, and anti-fabrication rules.

## 3. System context

What this shows: this program sits between a person and three outside systems, and it writes only to the local disk.

How to read it: solid arrows are calls this repository makes. The person does not talk to the specialists directly.

```mermaid
flowchart TB
    classDef person fill:#1e3a5f,stroke:#93c5fd,color:#f8fafc
    classDef system fill:#14532d,stroke:#86efac,color:#f0fdf4
    classDef outside fill:#3f3f46,stroke:#d4d4d8,color:#fafafa

    USER["Person at a terminal"]
    SYS["This CLI"]
    ANTH["Anthropic API or AWS Bedrock, chosen in main.ts"]
    GH["GitHub, through the MCP server"]
    NPM["npx, which starts the MCP servers"]
    DISK["Local reports/ and logs/"]

    USER -->|"npm run dev -- owner repo pr"| SYS
    SYS -->|"model calls"| ANTH
    SYS -->|"stdio"| NPM
    NPM -->|"GitHub MCP"| GH
    SYS -->|"writes three files"| DISK

    class USER person
    class SYS system
    class ANTH,GH,NPM,DISK outside
```

`src/main.ts` accepts Anthropic when `ANTHROPIC_API_KEY` is non-empty. Otherwise it accepts AWS only when `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_REGION` are all non-empty. A partial AWS set is a distinct error string. The SDK is then responsible for using those variables; this repository does not construct an AWS client.

## 4. Containers

What this shows: one Node process and two child processes.

How to read it: the SDK runs inside the CLI process. MCP servers are separate processes because `command` is `npx`.

```mermaid
flowchart TB
    classDef box fill:#14532d,stroke:#86efac,color:#f0fdf4
    classDef ext fill:#3f3f46,stroke:#d4d4d8,color:#fafafa

    subgraph PROC["Node process"]
        CLI["CLI src/main.ts"]
        ORCH["CodeReviewOrchestrator"]
        SDK["Claude Agent SDK query()"]
        SKILL[".claude/skills via settingSources project"]
    end
    subgraph CHILDREN["Child processes"]
        GHm["npx @modelcontextprotocol/server-github"]
        ESm["npx @eslint/mcp@latest"]
    end
    OUT["reports/*.json .md .html"]

    CLI --> ORCH --> SDK
    SDK --> SKILL
    SDK --> GHm
    SDK --> ESm
    CLI --> OUT

    class CLI,ORCH,SDK,SKILL box
    class GHm,ESm,OUT ext
```

## 5. Components inside the Node process

| Piece | Path | Responsibility |
|---|---|---|
| CLI | `src/main.ts` | Arguments, auth, model check, mkdir, three writes, exit code |
| Orchestrator | `src/orchestrator.ts` | Wrapper order, `query()` options, message loop, `safeParse` |
| Agents | `src/agents/*.ts` | Name, description, `inherit`, prompt, tool list |
| Prompts | `src/prompts/*.ts` | Delegation contract and anti-fabrication rules |
| MCP config | `src/config/mcp.config.ts` | Two stdio servers and the token mapping |
| Types | `src/types/*.ts` | Zod objects, enums, bounds, JSON Schema |
| Errors | `src/utils/error-handler.ts` | `ReviewError`, codes, retry, timeout, `formatError` |
| Rate limiter | `src/utils/rate-limiter.ts` | 60-second window, concurrency, `withRateLimit` |
| Reports | `src/utils/report-generator.ts` | JSON, Markdown, HTML |
| Logger | `src/utils/logger.ts` | Winston JSON files plus a non-production console |

`src/utils/index.ts` re-exports all of the above. A comment in that file still says the error handler and rate limiter are TODOs. The exports are not commented out. The implementations exist. Treat the comment as stale.

## 6. The orchestration engine

`performReview` calls `query()` once per attempt. These are the options, copied from `src/orchestrator.ts`.

| Option | Value | Why it is there | What changes if it is removed |
|---|---|---|---|
| `agents` | `code-quality-analyzer`, `test-coverage-analyzer`, `refactoring-suggester` | Registers the only legal delegation targets | The prompt's Task names would not resolve to these definitions |
| `allowedTools` | `Task`, `Skill`, `Read`, `Grep`, `Glob`, `mcp__github__*`, `mcp__eslint__*` | Names what the session may call | The reviewer test that reads the source would fail, and the fence would be gone |
| `settingSources` | `['project']` | Loads `.claude` from the project | The project Skill would not be part of project settings |
| `permissionMode` | `'dontAsk'` | Denies anything off the allowlist without a prompt | An unknown tool could stop and wait for a person |
| `model` | `process.env.ANTHROPIC_MODEL` | One model id for the run; specialists inherit it | Missing model throws `INVALID_CONFIG` before `query()` |
| `outputFormat` | `{ type: 'json_schema', schema: ReviewReportJSONSchema }` | Asks the SDK for a ReviewReport-shaped object | The loop would not see `structured_output` in the shape this code expects |
| `maxTurns` | `20` | Budget for fetch, three Tasks, and aggregation | A shorter budget could end the run before three specialists return |
| `mcpServers` | `mcpServersConfig` | Starts GitHub and ESLint | The prompt's GitHub tool names would have no server |

The delegation contract is in `buildOrchestratorPrompt`, not in a TypeScript scheduler:

1. Call `mcp__github__get_pull_request` and `mcp__github__get_pull_request_files`.
2. Do not substitute Bash, WebFetch, or Glob for those calls.
3. Invoke each of the three agents exactly once with the `Task` tool.
4. Do not do the specialist analysis in the orchestrator.
5. Do not emit the final report until all three Tasks have finished.
6. If a specialist cannot be invoked, fail. Do not return an empty report.
7. Aggregate without inventing files, lines, tests, or recommendations.
8. Fill `metadata.agentVersions` with `"1.0"` for every agent. The saved reports do that.

The prompt also says that if an agent fails partially, aggregate what was available. That sentence coexists with the "fail clearly" rule. Both are in the same prompt. The TypeScript loop does not reconcile them. It only accepts a schema-valid success or throws.

Subagent isolation is the `tools` array:

| Agent | Tools | Deliberately absent |
|---|---|---|
| `code-quality-analyzer` | `mcp__eslint__lint`, `Skill` | GitHub, Read, Grep, Glob, Bash |
| `test-coverage-analyzer` | `Skill` | ESLint and GitHub |
| `refactoring-suggester` | `Skill` | ESLint and GitHub |

`tests/orchestrator.test.ts` locks the ESLint split and the absence of any `mcp__github__` prefix on specialists. The orchestrator allowlist is wider than any specialist list. The prompt tells the orchestrator not to use Read, Grep, or Glob as substitutes for the specialists, even though those names are allowlisted.

## 7. Runtime views

### 7.1 Happy path

What this shows: the path from the terminal to three files when every gate passes.

How to read it: numbered messages are the order in the source. Specialist internals are the next diagram.

```mermaid
sequenceDiagram
    autonumber
    actor User as Person
    participant Main as main.ts
    participant Orch as CodeReviewOrchestrator
    participant Limit as RateLimiter
    participant SDK as query()
    participant GH as GitHub MCP
    participant Task as Task tool
    participant Zod as ReviewReportSchema
    participant Gen as ReportGenerator

    User->>Main: owner repo prNumber
    Main->>Main: auth and ANTHROPIC_MODEL
    Main->>Orch: reviewPullRequest
    Orch->>Orch: withTimeout starts
    Orch->>Limit: acquire 5000
    Limit-->>Orch: slot granted
    Orch->>SDK: prompt, agents, schema, mcpServers
    SDK->>GH: get_pull_request
    SDK->>GH: get_pull_request_files
    SDK->>Task: code-quality-analyzer
    SDK->>Task: test-coverage-analyzer
    SDK->>Task: refactoring-suggester
    SDK-->>Orch: result success plus structured_output
    Orch->>Zod: safeParse
    Zod-->>Orch: data
    Orch->>Limit: release
    Orch-->>Main: ReviewReport
    Main->>Gen: JSON, Markdown, HTML
    Gen-->>User: three paths under reports/
```

This diagram is the contract in `src/orchestrator.ts` and `src/prompts/orchestrator.prompt.ts`. The repository does not store a tool-call trace. The three JSON reports are the outputs that survived `safeParse`, not a recording of which MCP call happened on which turn.

`get_file_contents` is not named anywhere under `src/` or `tests/`. The prompt's GitHub steps are the two tools above. The unit test asserts the prompt does not contain `mcp__github__pull_request_read`.

### 7.2 What each specialist must return

What this shows: the object each prompt is told to produce, and the Zod object that can hold it inside `fileReviews`.

How to read it: the orchestrator does not parse these three schemas itself. It parses only `ReviewReportSchema`, which embeds them.

| Specialist | Prompt requires | Zod object | Numeric bound |
|---|---|---|---|
| `code-quality-analyzer` | file, issues, score, summary | `CodeQualityResultSchema` | `overallScore` 0..100 |
| `test-coverage-analyzer` | file, hasTests, test files, gaps, estimate, summary | `TestCoverageResultSchema` | `coverageEstimate` 0..100 |
| `refactoring-suggester` | file, suggestions, summary | `RefactoringSuggestionSchema` | none on the text fields |

Issue `line` is `z.number()` with no integer or positive check. Summary counts (`totalFiles`, `overallScore`, `criticalIssues`, `highPriorityTests`, `refactoringOpportunities`) are `z.number()` with no 0..100 cap. A report can therefore be schema-valid and still disagree with its own arrays. The saved PR 3 report does.

### 7.3 Failure paths

What this shows: which failures return immediately, which may be repeated, and which are only names in `ErrorCodes`.

How to read it: a red node leaves the process with exit code 1. A blue node may loop inside `withRetry`.

```mermaid
flowchart TD
    classDef fast fill:#7f1d1d,stroke:#fca5a5,color:#fef2f2
    classDef retry fill:#1e3a5f,stroke:#93c5fd,color:#f8fafc
    classDef ok fill:#14532d,stroke:#86efac,color:#f0fdf4

    START["reviewPullRequest"] --> MODEL{"ANTHROPIC_MODEL set?"}
    MODEL -->|no| IC["INVALID_CONFIG"]
    MODEL -->|yes| CALL["performReview"]
    CALL --> RES{"message"}
    RES -->|"success and structured_output"| SP{"safeParse"}
    SP -->|fail| VF["VALIDATION_FAILED"]
    SP -->|pass| OK["return ReviewReport"]
    RES -->|"result, subtype not success"| SO["STRUCTURED_OUTPUT_FAILED"]
    RES -->|"loop ends with nothing"| SO
    CALL -->|"other Error"| AGAIN{"shouldRetry"}
    AGAIN -->|false| FAST["throw original"]
    AGAIN -->|"true, attempts left"| WAIT["backoff plus jitter"]
    WAIT --> CALL
    AGAIN -->|"true, no attempts left"| EX["RETRY_EXHAUSTED"]
    START -->|"outer timer"| TO["AGENT_TIMEOUT"]

    class IC,VF,SO,FAST,EX,TO fast
    class WAIT,AGAIN retry
    class OK ok
```

`INVALID_CONFIG`, `VALIDATION_FAILED`, and `STRUCTURED_OUTPUT_FAILED` are listed as deterministic inside `shouldRetry`, so `withRetry` rethrows them. `AGENT_TIMEOUT` is raised by the outer `withTimeout`, which is outside `withRetry`, so the timeout is not fed back into the retry loop.

CLI failures that happen before `reviewPullRequest` (bad arguments, missing auth, incomplete AWS, missing model) do not use `ErrorCodes`. They print a sentence and set `process.exitCode = 1`.

Declared and not thrown anywhere in `src/`: `MISSING_API_KEY`, `MISSING_GITHUB_TOKEN`, `PR_NOT_FOUND`, `FILE_NOT_FOUND`, `GITHUB_API_ERROR`, `RATE_LIMITED`, `AGENT_FAILED`, `UNKNOWN_ERROR`.

### 7.4 Allowlist versus everything else

What this shows: `dontAsk` has two answers.

How to read it: the allowlist is the parent session. A specialist still has its own shorter `tools` list.

```mermaid
flowchart TD
    classDef allow fill:#14532d,stroke:#86efac,color:#f0fdf4
    classDef deny fill:#7f1d1d,stroke:#fca5a5,color:#fef2f2

    TOOL["A tool call"] --> LIST{"Name in allowedTools?"}
    LIST -->|yes| MODE["permissionMode dontAsk allows it"]
    LIST -->|no| DENY["dontAsk denies it, no prompt"]
    MODE --> WHO{"Which agent?"}
    WHO -->|"orchestrator session"| PARENT["Task, Skill, Read, Grep, Glob, mcp__github__*, mcp__eslint__*"]
    WHO -->|"code-quality-analyzer"| QA["mcp__eslint__lint and Skill"]
    WHO -->|"the other two specialists"| SK["Skill only"]

    class MODE,PARENT,QA,SK allow
    class DENY deny
```

## 8. State

### 8.1 Review lifecycle

What this shows: the states implied by `reviewPullRequest` and `main`.

How to read it: there is no explicit state machine in the code. The names match the control flow.

```mermaid
stateDiagram-v2
    [*] --> Validating
    Validating --> Failed: bad args, auth, or model
    Validating --> WaitingForSlot: reviewPullRequest
    WaitingForSlot --> Running: acquire returns
    Running --> Retrying: retryable error and attempts remain
    Retrying --> Running: after backoff
    Running --> Validated: safeParse succeeds
    Running --> Failed: deterministic error, timeout, or retries exhausted
    Retrying --> Failed: retries exhausted
    Validated --> Reported: three files written
    Reported --> [*]
    Failed --> [*]
```

### 8.2 Sliding window

What this shows: `RateLimiter` memory.

How to read it: records older than 60 seconds are dropped. Concurrency is a counter, not a record.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Checking: acquire
    Checking --> WaitingSlot: activeRequests >= maxConcurrent
    WaitingSlot --> Checking: release wakes the queue
    Checking --> WaitingWindow: canProceed is false
    WaitingWindow --> Checking: oldest record ages out, or 5s cap
    Checking --> Holding: slot taken and history appended
    Holding --> Idle: release
```

Defaults in `DEFAULT_RATE_LIMITS`: 50 requests per minute, 100000 tokens per minute, 5 concurrent. The orchestrator estimates 5000 tokens for the one `acquire` call. `withRateLimit` calls `release()` with no actual token count, so the estimate is never corrected on that path. `release(actualTokens)` exists and is unused by the wrapper.

`waitForRateLimit` sleeps until the oldest record is 60 seconds old, plus 100 ms, clamped to the range 100 ms..5000 ms. `canProceed` also returns false when concurrency is full, but the concurrency wait is a separate queue in `acquire` that runs first.

### 8.3 Retry decision

What this shows: one catch block in `withRetry`.

How to read it: `maxRetries` from the orchestrator is 2, so the loop runs 3 times (`attempt` from 1 through `maxRetries + 1`).

```mermaid
flowchart TD
    classDef stop fill:#7f1d1d,stroke:#fca5a5,color:#fef2f2
    classDef go fill:#14532d,stroke:#86efac,color:#f0fdf4

    TRY["call fn"] -->|throw| POL{"shouldRetry provided and false?"}
    POL -->|yes| ORIG["throw the original error"]
    POL -->|no| LAST{"attempt > maxRetries?"}
    LAST -->|yes| EXH["RETRY_EXHAUSTED"]
    LAST -->|no| DELAY["sleep base * 2^(attempt-1) + jitter"]
    DELAY --> TRY
    TRY -->|return| DONE["return value"]

    class ORIG,EXH stop
    class DONE,DELAY go
```

Worked delays for the orchestrator's `retryBaseDelay` of 1000 ms. Jitter is `Math.random() * 100`, so each wait is a half-open range.

| Failure on attempt | Exponent | Wait before the next attempt |
|---:|---:|---|
| 1 | 0 | 1000 ms to just under 1100 ms |
| 2 | 1 | 2000 ms to just under 2100 ms |
| 3 | — | `RETRY_EXHAUSTED`, no further wait |

The function default is `maxRetries = 3` and `delayMs = 1000` when a caller omits them. The orchestrator does not omit them.

### 8.4 Structured output

What this shows: the only three ways the `for await` loop ends.

```mermaid
flowchart TD
    classDef ok fill:#14532d,stroke:#86efac,color:#f0fdf4
    classDef bad fill:#7f1d1d,stroke:#fca5a5,color:#fef2f2

    MSG["SDK message"] --> T{"type === result?"}
    T -->|no| MSG
    T -->|yes| S{"subtype === success and structured_output?"}
    S -->|yes| P{"safeParse"}
    P -->|success| RET["return validation.data"]
    P -->|failure| V["VALIDATION_FAILED"]
    S -->|no| F{"subtype is success?"}
    F -->|no| SO["STRUCTURED_OUTPUT_FAILED"]
    F -->|"success but no structured_output"| MSG
    MSG -->|"iterator ends"| NONE["STRUCTURED_OUTPUT_FAILED, no success message"]

    class RET ok
    class V,SO,NONE bad
```

A success message without `structured_output` is ignored. The loop keeps reading. Only a non-success `result`, a failed parse, or the end of the iterator throws.

## 9. Data

What this shows: the one object that may be written to disk.

How to read it: every box is a Zod object or a nested object in `src/types/`.

```mermaid
classDiagram
    class ReviewReport {
        pullRequest
        fileReviews
        summary
        recommendations
        metadata
    }
    class PullRequest {
        owner: string
        repo: string
        number: number
    }
    class FileReview {
        file: string
        codeQuality
        testCoverage
        refactorings
    }
    class CodeQualityResult {
        file: string
        issues
        overallScore: 0..100
        summary: string
    }
    class Issue {
        line: number
        severity
        category
        description: string
        suggestion: string
    }
    class TestCoverageResult {
        file: string
        hasTests: boolean
        testFiles
        untestedPaths
        coverageEstimate: 0..100
        summary: string
    }
    class UntestedPath {
        type
        location: string
        priority
        reasoning: string
        suggestedTest: string
    }
    class RefactoringSuggestion {
        file: string
        suggestions
        summary: string
    }
    class Suggestion {
        type
        location: string
        impact
        description: string
        before: string
        after: string
        benefits: string
    }
    class Summary {
        totalFiles: number
        overallScore: number
        criticalIssues: number
        highPriorityTests: number
        refactoringOpportunities: number
    }
    class Recommendation {
        priority
        category: string
        description: string
        files
    }
    class Metadata {
        analyzedAt: string
        duration: number
        agentVersions
    }
    ReviewReport --> PullRequest
    ReviewReport --> FileReview
    ReviewReport --> Summary
    ReviewReport --> Recommendation
    ReviewReport --> Metadata
    FileReview --> CodeQualityResult
    FileReview --> TestCoverageResult
    FileReview --> RefactoringSuggestion
    CodeQualityResult --> Issue
    TestCoverageResult --> UntestedPath
    RefactoringSuggestion --> Suggestion
```

| Enum | Values |
|---|---|
| Issue severity | `critical`, `high`, `medium`, `low`, `info` |
| Issue category | `security`, `performance`, `maintainability`, `style`, `bug-risk`, `best-practice` |
| Untested path type | `function`, `class`, `branch`, `edge-case` |
| Untested priority and recommendation priority | `critical`, `high`, `medium`, `low` |
| Refactoring type | `extract-function`, `rename`, `modernize`, `simplify`, `pattern-improvement` |
| Refactoring impact | `low`, `medium`, `high` |

`zodToJsonSchema(..., { $refStrategy: 'root' })` builds `ReviewReportJSONSchema` and the three specialist schemas. `$refStrategy: 'root'` is there so `$ref` nodes are inlined for the SDK, which is what the comment in `src/types/report-types.ts` says. Runtime `safeParse` still runs because the schema sent to the SDK is not the same check as the Zod parse in this process. The tests cover the Zod objects. They do not call the live SDK.

## 10. Security and bounded autonomy

What this shows: seven layers. A request has to pass all of them before it is a file.

How to read it: top is the first fence the model meets. Bottom is the fence that does not trust the model.

```mermaid
flowchart TB
    classDef fence fill:#1e3a5f,stroke:#93c5fd,color:#f8fafc
    classDef last fill:#14532d,stroke:#86efac,color:#f0fdf4

    A["allowedTools allowlist"] --> B["permissionMode dontAsk"]
    B --> C["per-subagent tools"]
    C --> D["settingSources project"]
    D --> E["prompt anti-fabrication rules"]
    E --> F["ReviewReportSchema.safeParse"]
    F --> G["errors and exit code, secrets stay in the environment"]

    class A,B,C,D,E fence
    class F,G last
```

| Threat the code is shaped against | What the code does |
|---|---|
| A specialist clones or comments on GitHub | No specialist `tools` entry starts with `mcp__github__` |
| Every specialist lints the world | `mcp__eslint__lint` is only on `code-quality-analyzer` |
| An unknown tool waits for a human | `dontAsk` |
| A skill from the user profile is required | `settingSources` is only `project` |
| The model returns a plausible but wrong shape | `safeParse`, then `VALIDATION_FAILED`, not retried |
| A token is committed in source | MCP env is `process.env.GITHUB_TOKEN \|\| ''`; `.env` is gitignored; a unit test checks the mapping |
| A report filename contains a path | `owner` and `repo` are replaced with `_` outside `[A-Za-z0-9._-]` |

The allowlist still contains `Read`, `Grep`, and `Glob`. The prompt asks the orchestrator not to use them instead of Task. That is a prompt rule, not a second allowlist. A model that ignores the prompt can still call those three tools, because they are allowlisted.

## 11. Reliability

What this shows: why a timeout covers retries and rate-limit waits.

How to read it: the outer box is the clock. Everything inside it spends that clock.

```mermaid
flowchart TB
    classDef clock fill:#7f1d1d,stroke:#fca5a5,color:#fef2f2
    classDef inner fill:#1e3a5f,stroke:#93c5fd,color:#f8fafc

    subgraph CLOCK["withTimeout, default 300000 ms"]
        RL["withRateLimit acquire 5000"]
        RT["withRetry, 2 retries, base 1000 ms"]
        PR["performReview / query()"]
        RL --> RT --> PR
    end

    class CLOCK clock
    class RL,RT,PR inner
```

`withTimeout` races `fn()` against `setTimeout`. There is no `clearTimeout` and no abort signal. When the timer wins, the caller receives `AGENT_TIMEOUT` and the underlying promise keeps running. That is the behavior of this function, not an extra mechanism.

Constructor defaults, overridable through `OrchestratorOptions`: timeout 300000, retryCount 2, retryBaseDelay 1000. A caller can inject a `RateLimiter`. `main.ts` uses `new CodeReviewOrchestrator()` with no options.

## 12. Observability

| Event | Level | Fields |
|---|---|---|
| `Starting code review` | info | `owner`, `repo`, `prNumber`, plus `service: code-review-system` and a timestamp |
| `Code review completed` | info | those three, `score`, `duration`, `status: success` |
| `Code review failed` | error | those three, `error`, `stack`, `status: failed` |
| `Subagent starting` / `Subagent completed` | debug | `agent`, `file`, and `duration` on completion |

The file transports are `logs/error.log` (level `error`) and `logs/combined.log`. The console transport is added only when `NODE_ENV` is not `production`, with color and a printf. `LOG_LEVEL` selects the logger level and defaults to `info`, so the debug subagent lines are silent unless the level is lowered. Nothing in `src/` calls `logAgentStart` or `logAgentComplete`.

`formatError` prints `[CODE] message` for a `ReviewError`, otherwise `Error.message` or `String(error)`.

## 13. Tests

What this shows: the offline suite. It does not call the model.

How to read it: the bottom row is the regression the reviewer tests added by reading `orchestrator.ts` as text.

```mermaid
flowchart TB
    classDef t fill:#1e3a5f,stroke:#93c5fd,color:#f8fafc
    SCH["schemas.test.ts, 11"] --> RISK1["bad enums and scores cannot pass Zod"]
    ORCH["orchestrator.test.ts, 13"] --> RISK2["agents, MCP, prompt, allowlist, dontAsk"]
    ERR["error-handler.test.ts, 7"] --> RISK3["retry policy and timeout code"]
    RATE["rate-limiter.test.ts, 7"] --> RISK4["window, concurrency, finally release"]
    REP["report-generator.test.ts, 3"] --> RISK5["identity is data, not a hardcoded PR"]
    class SCH,ORCH,ERR,RATE,REP t
```

`npm test` on this workspace: Vitest v4.0.16, 5 files, 41 tests passed, duration 472 ms. `npm run lint` and `npm run build` both exited 0. `lint` is `tsc --noEmit`. `build` is `tsc` and writes `dist/` because `rootDir` is `src`.

The live command is intentionally not part of the suite. The comment names `npm run dev -- octocat Hello-World 1`.

## 14. Execution view

```text
terminal
  npm run dev -- <owner> <repo> <pr>
    node / tsx src/main.ts
      dotenv.config()
      CodeReviewOrchestrator
        query()
          npx -y @modelcontextprotocol/server-github
          npx -y @eslint/mcp@latest
      reports/<safeOwner>_<safeRepo>_<pr>.json
      reports/<safeOwner>_<safeRepo>_<pr>.md
      reports/<safeOwner>_<safeRepo>_<pr>.html
      logs/combined.log
      logs/error.log
```

`mkdir` on `reports/` is recursive. Writes use `utf8` and `Promise.all`. The process does not call `process.exit`. It sets `process.exitCode`.

## 15. Evidence

Stored `summary` values:

| PR | File | Score | Critical | High-priority tests | Refactorings | Recommendations | metadata.duration | analyzedAt |
|---:|---|---:|---:|---:|---:|---:|---:|---|
| 1 | `fixtures/clean-code.ts` | 82 | 0 | 7 | 7 | 13 | 15000 | 2026-12-01T12:00:00Z |
| 2 | `src/todo.ts` | 15 | 3 | 15 | 5 | 7 | 15000 | 2026-12-03T00:00:00Z |
| 3 | `src/premium.ts` | 24 | 7 | 7 | 10 | 15 | 45000 | 2026-12-03T00:00:00Z |

Counted from the arrays in the same JSON files:

| PR | Issues by severity | Untested paths by priority | Suggestions by type | Suggestion count |
|---:|---|---|---|---:|
| 1 | low 3, medium 2, info 1 | critical 6, high 5, medium 4, low 2 | modernize 3, extract-function 2, simplify 1, pattern-improvement 1 | 7 |
| 2 | critical 3, high 5, medium 4, low 2 | critical 9, high 9, medium 8 | pattern-improvement 2, rename 1, extract-function 1, simplify 1 | 5 |
| 3 | critical 5, high 5, medium 6 | critical 7, high 3 | extract-function 3, pattern-improvement 2, rename 1, modernize 1, simplify 1 | 8 |

All three files have `hasTests: false` and `coverageEstimate: 0`. All three `agentVersions` maps are `"1.0"`. Where the summary and the count disagree, the JSON still parsed, which is consistent with a schema that does not cross-check those numbers.

What this shows: stored scores only.

```mermaid
xychart-beta
    title "Stored overallScore by pull request"
    x-axis ["PR 1", "PR 2", "PR 3"]
    y-axis "score" 0 --> 100
    bar [82, 15, 24]
```

## 16. Decisions

| ADR | Decision |
|---|---|
| [0001](docs/adr/0001-record-architecture-decisions.md) | Keep decisions next to the code, in `docs/adr/` |
| [0002](docs/adr/0002-orchestrator-workers-via-task.md) | Three specialists, each invoked with `Task` |
| [0003](docs/adr/0003-github-and-eslint-via-mcp.md) | GitHub and ESLint are stdio MCP servers |
| [0004](docs/adr/0004-zod-json-schema-and-safeparse.md) | JSON Schema for the SDK, Zod again at runtime |
| [0005](docs/adr/0005-allowlist-project-settings-dontask.md) | Allowlist, project settings, `dontAsk` |
| [0006](docs/adr/0006-least-privilege-per-subagent.md) | Each specialist gets a shorter tool list |
| [0007](docs/adr/0007-centralized-retry-policy.md) | One `shouldRetry`, three codes fail fast |
| [0008](docs/adr/0008-timeout-wraps-limit-and-retry.md) | The timeout is the outer clock |
| [0009](docs/adr/0009-dynamic-report-identity.md) | Reports print `pullRequest`, they do not hardcode it |
| [0010](docs/adr/0010-anthropic-or-complete-aws.md) | Anthropic or a complete AWS triple, never a partial AWS set |
| [0011](docs/adr/0011-sanitized-report-filenames.md) | Filenames keep only a safe character set |

## 17. Quality scenarios

| # | Stimulus | Response in this repository | Where it is checked |
|---|---|---|---|
| 1 | `npm run dev` with fewer than three arguments | Usage line, exit code 1, no `query()` | `src/main.ts` |
| 2 | PR argument `1.5` or `0` or `-1` | `PR number must be a positive integer.`, exit code 1 | `src/main.ts` integer and `String(prNumber) !== prStr` |
| 3 | Only `AWS_REGION` is set | Incomplete AWS message, exit code 1 | `src/main.ts` |
| 4 | Auth is present, `ANTHROPIC_MODEL` is not | CLI message, and `reviewPullRequest` would throw `INVALID_CONFIG` if reached | `src/main.ts`, `src/orchestrator.ts` |
| 5 | Structured output fails Zod | `VALIDATION_FAILED`, not retried | `performReview`, `shouldRetry` |
| 6 | SDK returns a non-success `result` | `STRUCTURED_OUTPUT_FAILED` | `performReview` |
| 7 | The same retryable error happens three times | `RETRY_EXHAUSTED` after two waits | `withRetry` called with `retryCount` 2 |
| 8 | The wrapped operation exceeds 300000 ms | `AGENT_TIMEOUT` with `timeoutMs` metadata | `withTimeout` |
| 9 | Report identity is PR 37 on another repo | Markdown and HTML contain that owner, repo, and number | `tests/report-generator.test.ts` |
| 10 | A specialist definition is inspected | No GitHub tool; ESLint only on code quality; every model is `inherit` | `tests/orchestrator.test.ts` |

## 18. Risks and limitations

| Risk | Why it is real here | Mitigation that exists |
|---|---|---|
| Timeout does not stop `query()` | `Promise.race` plus `setTimeout`, no abort | The caller still gets `AGENT_TIMEOUT` |
| Summary can disagree with findings | Schema does not cross-check; PR 3's JSON disagrees | JSON keeps both; readers can count |
| Report duration is not the logger duration | Prompt says the model may estimate `metadata.duration` | Logger records its own `duration` field |
| Subagent debug logs never fire | Helpers are unused | The three info/error events still fire |
| `PROJECT_ROOT` is unused | Only `.env.example` and the starter README mention it | Skills load from the working directory |
| HTML hides file findings | `generateHTMLReport` renders recommendations only | Markdown shows a truncated file section; JSON is complete |
| Prompt allows partial aggregation and also forbids empty reports | Both sentences are in `orchestrator.prompt.ts` | `safeParse` still rejects a wrong shape |
| Stale TODO in `src/utils/index.ts` | Comment says implementations are unfinished | The functions are exported and tested |
| Course skills README asks for skills that are not here | Only `javascript-best-practices/` exists | The code-quality prompt names that one skill |
| `reports/` is gitignored | `.gitignore` lists `reports/` | Files are present in this working tree |

No test or report in this repository records a failed Skill name lookup. The prompt tells the specialist to pass `javascript-best-practices` to the `Skill` tool, and that folder exists. Anything beyond that is not evidenced here.

## 19. Future directions

Not current behavior.

- Pass an abort signal into `query()` when the timeout wins, because `Promise.race` does not.
- Add a Zod `.superRefine` that recomputes `summary` from `fileReviews`, because the saved reports already disagree.
- Either call the subagent log helpers or remove them, because dead observability looks like coverage.
- If skills must live outside the working directory, read `PROJECT_ROOT` in the process that sets `settingSources`.
- Render file findings in HTML, because the Markdown path already decided they matter.
- Record one `query()` transcript next to `reports/*.json`, because the sequence in this document is a contract, not a trace.
- Add specialists only by extending the `agents` map, the allowlist, the prompt's "exactly once" list, and the schema together.

## 20. Glossary

| Term | Meaning in this repository |
|---|---|
| Task | The SDK tool the orchestrator prompt says must invoke each specialist once |
| Subagent | An `AgentDefinition` in the `agents` map |
| Orchestrator | `CodeReviewOrchestrator` plus `buildOrchestratorPrompt` |
| MCP | A stdio server in `mcpServersConfig`, reached as `mcp__github__*` or `mcp__eslint__*` |
| Skill | The tool, and the markdown file `.claude/skills/javascript-best-practices/SKILL.md` |
| Structured output | `message.structured_output` validated by `ReviewReportSchema` |
| Allowlist | The `allowedTools` array |
| dontAsk | `permissionMode` that denies non-allowlisted tools without prompting |
| settingSources | `['project']`, so project `.claude` settings load |
| Sliding window | `requestHistory` entries newer than `Date.now() - 60000` |
| Jitter | `Math.random() * 100` added to each backoff |
| safeParse | Zod's non-throwing parse; failure becomes `VALIDATION_FAILED` |
