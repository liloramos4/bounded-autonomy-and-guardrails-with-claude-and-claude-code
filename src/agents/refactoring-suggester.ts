import { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { REFACTORING_SUGGESTER_PROMPT } from '../prompts/index.js';

/**
 * Refactoring Suggester Agent
 *
 * Specialized agent for identifying refactoring opportunities:
 * - Extract function opportunities
 * - Rename improvements
 * - Modernization suggestions
 * - Simplification opportunities
 * - Pattern improvements
 * - Dead/redundant logic removal
 *
 * Routes to: Code modernization and structure improvements
 */
export const refactoringSuggester: AgentDefinition = {
  description:
    'Identifies refactoring opportunities including function extraction, renaming, modernization, simplification, and pattern improvements. Provides concrete before/after code examples with clear impact assessment.',
  model: 'inherit',
  prompt: REFACTORING_SUGGESTER_PROMPT,
  tools: [
    'Skill'
  ]
};
