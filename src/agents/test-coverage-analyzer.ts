import { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { TEST_COVERAGE_ANALYZER_PROMPT } from '../prompts/index.js';

/**
 * Test Coverage Analyzer Agent
 *
 * Specialized agent for analyzing test coverage:
 * - Detection of test file existence
 * - Identification of untested functions, classes, branches, and edge cases
 * - Coverage estimation
 * - Actionable test suggestions
 *
 * Routes to: Coverage gap analysis and test planning
 */
export const testCoverageAnalyzer: AgentDefinition = {
  description:
    'Analyzes test coverage for code files, identifying untested functions, classes, branches, and edge cases. Provides coverage estimates and actionable test suggestions with specific test case recommendations.',
  model: 'inherit',
  prompt: TEST_COVERAGE_ANALYZER_PROMPT,
  tools: [
    'Skill'
  ]
};
