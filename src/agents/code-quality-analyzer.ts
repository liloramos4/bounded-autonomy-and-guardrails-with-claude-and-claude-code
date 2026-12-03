import { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { CODE_QUALITY_ANALYZER_PROMPT } from '../prompts/index.js';

/**
 * Code Quality Analyzer Agent
 *
 * Specialized agent for analyzing code quality aspects:
 * - Security vulnerabilities
 * - Performance issues
 * - Maintainability concerns
 * - Style compliance
 * - Bug risk detection
 * - Best practice violations
 *
 * Routes to: Code reviews focusing on quality metrics and patterns
 */
export const codeQualityAnalyzer: AgentDefinition = {
  description:
    'Analyzes code for quality issues including security vulnerabilities, performance problems, maintainability concerns, and best practice violations. Focuses on concrete code-quality issues with file-specific findings and severity levels.',
  model: 'inherit',
  prompt: CODE_QUALITY_ANALYZER_PROMPT,
  tools: [
    'mcp__eslint__lint',
    'Skill'
  ]
};
