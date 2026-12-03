# Add a specialist

This is a map of the places the current three specialists are wired. It is not a new agent. Nothing in this guide is implemented until those sites change together.

## Where the three specialists live

| Step | File | What would be incomplete if you skip it |
|---|---|---|
| Definition | `src/agents/<name>.ts` and `src/agents/index.ts` | `query()` cannot register the agent |
| Prompt | `src/prompts/<name>.prompt.ts` and `src/prompts/index.ts` | The definition has nothing to instruct |
| Orchestrator map | `agents` in `src/orchestrator.ts` | The Task name does not resolve |
| Orchestrator prompt | `buildOrchestratorPrompt` | The model is not told to call it exactly once |
| Allowlist | `allowedTools` | A new MCP prefix would be denied by `dontAsk` |
| Schema | `src/types/analysis-results.ts` and `ReviewReportSchema` | `safeParse` would reject the new field or ignore it |
| Tests | `tests/orchestrator.test.ts`, `tests/schemas.test.ts` | The source-string checks would still describe only three agents |
| Report | `src/utils/report-generator.ts` | Markdown would not show the new section; JSON would, because it dumps the object |

## Privileges to copy, not widen

Match the existing pattern unless there is a reason not to:

- `model: 'inherit'`
- `Skill` if the specialist should read `.claude/skills/javascript-best-practices/SKILL.md`
- no `mcp__github__` tool
- `mcp__eslint__lint` only if the specialist is a linter, which today means only code quality

## Prompt obligations that already exist

The orchestrator prompt says the three names are mandatory and that an empty report is not a substitute. A fourth name has to be added to that sentence. Leaving the old sentence in place would still require exactly those three and would not require the new one.

## What not to do

Do not grant the new specialist the parent allowlist. Do not point `PROJECT_ROOT` at a skill and expect `src/` to read it. No TypeScript file reads `PROJECT_ROOT`.
