import { describe, expect, it } from 'vitest';

import {
  codeQualityAnalyzer,
  refactoringSuggester,
  testCoverageAnalyzer
} from '../src/agents/index.js';
import { mcpServersConfig } from '../src/config/mcp.config.js';
import { buildOrchestratorPrompt } from '../src/prompts/index.js';

describe('Subagent configuration', () => {
  it('uses model inherit and Skill for every subagent', () => {
    for (const agent of [
      codeQualityAnalyzer,
      testCoverageAnalyzer,
      refactoringSuggester
    ]) {
      expect(agent.model).toBe('inherit');
      expect(agent.tools).toContain('Skill');
      expect(agent.description.length).toBeGreaterThan(20);
    }
  });

  it('keeps GitHub MCP access out of specialized subagents', () => {
    for (const agent of [
      codeQualityAnalyzer,
      testCoverageAnalyzer,
      refactoringSuggester
    ]) {
      expect(
        agent.tools?.some(tool => tool.startsWith('mcp__github__'))
      ).toBe(false);
    }
  });

  it('gives ESLint only to the code-quality analyzer', () => {
    expect(codeQualityAnalyzer.tools).toContain('mcp__eslint__lint');
    expect(testCoverageAnalyzer.tools).not.toContain('mcp__eslint__lint');
    expect(refactoringSuggester.tools).not.toContain('mcp__eslint__lint');
  });
});

describe('MCP configuration', () => {
  it('configures GitHub and ESLint stdio servers', () => {
    expect(mcpServersConfig.github).toMatchObject({
      type: 'stdio',
      command: 'npx'
    });

    expect(mcpServersConfig.eslint).toMatchObject({
      type: 'stdio',
      command: 'npx'
    });
  });

  it('does not hardcode a GitHub token', () => {
    expect(
      mcpServersConfig.github.env.GITHUB_PERSONAL_ACCESS_TOKEN
    ).toBe(process.env.GITHUB_TOKEN || '');
  });
});

describe('Orchestrator prompt contract', () => {
  const prompt = buildOrchestratorPrompt('octocat', 'Hello-World', 1);

  it('identifies the requested PR', () => {
    expect(prompt).toContain('octocat');
    expect(prompt).toContain('Hello-World');
    expect(prompt).toContain('1');
  });

  it('explicitly invokes every subagent', () => {
    expect(prompt).toContain('Use the code-quality-analyzer agent');
    expect(prompt).toContain('Invoke the test-coverage-analyzer agent');
    expect(prompt).toContain('Invoke the refactoring-suggester agent');
  });

  it('requires the runtime-confirmed GitHub PR tools', () => {
    expect(prompt).toContain('mcp__github__get_pull_request');
    expect(prompt).toContain('mcp__github__get_pull_request_files');
    expect(prompt).not.toContain('mcp__github__pull_request_read');
  });

  it('makes Task delegation mandatory for all three subagents', () => {
    expect(prompt).toContain('You MUST use the Task tool');
    expect(prompt).toContain('code-quality-analyzer');
    expect(prompt).toContain('test-coverage-analyzer');
    expect(prompt).toContain('refactoring-suggester');
    expect(prompt).toContain('Wait for the results of ALL THREE subagents');
    expect(prompt).toContain('Do NOT call StructuredOutput');
  });

  it('requires the ReviewReport sections', () => {
    for (const section of [
      'pullRequest',
      'fileReviews',
      'summary',
      'recommendations',
      'metadata'
    ]) {
      expect(prompt).toContain(section);
    }
  });
});

// The real integration check intentionally remains outside the offline unit suite.
// It will be executed manually with:
// npm run dev -- octocat Hello-World 1


describe('reviewer-required SDK configuration', () => {
  it('allowlists Task, project tools, GitHub MCP, and ESLint MCP', async () => {
    const { readFile } = await import('node:fs/promises');

    const source = await readFile(
      new URL('../src/orchestrator.ts', import.meta.url),
      'utf8'
    );

    const requiredTools = [
      "'Task'",
      "'Skill'",
      "'Read'",
      "'Grep'",
      "'Glob'",
      "'mcp__github__*'",
      "'mcp__eslint__*'",
    ];

    for (const tool of requiredTools) {
      expect(source).toContain(tool);
    }
  });

  it('loads project settings so project Skills are available', async () => {
    const { readFile } = await import('node:fs/promises');

    const source = await readFile(
      new URL('../src/orchestrator.ts', import.meta.url),
      'utf8'
    );

    expect(source).toContain(
      "settingSources: ['project']"
    );
  });

  it('uses dontAsk to deny non-allowlisted tools without prompting', async () => {
    const { readFile } = await import('node:fs/promises');

    const source = await readFile(
      new URL('../src/orchestrator.ts', import.meta.url),
      'utf8'
    );

    expect(source).toContain(
      "permissionMode: 'dontAsk'"
    );
  });
});
