import { query, AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { ReviewReport, ReviewReportSchema, ReviewReportJSONSchema } from './types/index.js';
import { buildOrchestratorPrompt } from './prompts/index.js';
import {
  codeQualityAnalyzer,
  testCoverageAnalyzer,
  refactoringSuggester
} from './agents/index.js';
import { mcpServersConfig } from './config/mcp.config.js';
import {
  RateLimiter,
  withRateLimit,
  withRetry,
  withTimeout,
  ReviewError,
  ErrorCodes
} from './utils/index.js';
import { logReviewStart, logReviewComplete, logReviewError } from './utils/logger.js';

/**
 * Orchestrator configuration options
 */
export interface OrchestratorOptions {
  /** Injected rate limiter instance. If not provided, a new instance is created with defaults */
  rateLimiter?: RateLimiter;
  /** Timeout in milliseconds for the entire orchestration operation including retries (default: 300000 = 5 minutes) */
  timeout?: number;
  /** Maximum number of retries for transient failures only; deterministic errors fail immediately (default: 2) */
  retryCount?: number;
  /** Base delay in milliseconds for exponential backoff retry (default: 1000) */
  retryBaseDelay?: number;
}

/**
 * Main Code Review Orchestrator
 * Coordinates subagents to analyze pull requests and generate comprehensive reports
 */
export class CodeReviewOrchestrator {
  private rateLimiter: RateLimiter;
  private timeout: number;
  private retryCount: number;
  private retryBaseDelay: number;

  constructor(options: OrchestratorOptions = {}) {
    this.rateLimiter = options.rateLimiter || new RateLimiter();
    this.timeout = options.timeout ?? 300000; // 5 minutes default
    this.retryCount = options.retryCount ?? 2;
    this.retryBaseDelay = options.retryBaseDelay ?? 1000;
  }

  /**
   * Review a pull request using parallel subagent analysis
   * @param owner - Repository owner
   * @param repo - Repository name
   * @param prNumber - Pull request number
   * @returns Complete review report
   */
  async reviewPullRequest(
    owner: string,
    repo: string,
    prNumber: number
  ): Promise<ReviewReport> {
    logReviewStart(owner, repo, prNumber);
    const startTime = Date.now();

    try {
      const model = process.env.ANTHROPIC_MODEL;
      if (!model) {
        throw new ReviewError(
          'ANTHROPIC_MODEL environment variable is required for orchestration',
          ErrorCodes.INVALID_CONFIG,
          { required: 'ANTHROPIC_MODEL' }
        );
      }

      const result = await withTimeout(
        () =>
          withRateLimit(
            this.rateLimiter,
            () =>
              withRetry(
                () => this.performReview(owner, repo, prNumber, model),
                this.retryCount,
                this.retryBaseDelay,
                {
                  shouldRetry: (error) => {
                    // Deterministic errors should not be retried
                    if (error instanceof ReviewError) {
                      const deterministicErrors: Record<string, true> = {
                        [ErrorCodes.INVALID_CONFIG]: true,
                        [ErrorCodes.VALIDATION_FAILED]: true,
                        [ErrorCodes.STRUCTURED_OUTPUT_FAILED]: true
                      };
                      return !deterministicErrors[error.code];
                    }
                    // Unknown/transient errors can be retried
                    return true;
                  }
                }
              ),
            5000 // Estimated tokens for orchestration request
          ),
        this.timeout,
        `Pull request review orchestration exceeded timeout of ${this.timeout}ms`
      );

      const duration = Date.now() - startTime;
      logReviewComplete(owner, repo, prNumber, result.summary.overallScore, duration);

      return result;
    } catch (error) {
      logReviewError(
        owner,
        repo,
        prNumber,
        error instanceof Error ? error : new Error(String(error))
      );
      throw error;
    }
  }

  /**
   * Perform the actual PR review orchestration
   * @param owner - Repository owner
   * @param repo - Repository name
   * @param prNumber - Pull request number
   * @param model - Model identifier from environment
   * @returns Review report from orchestration
   */
  private async performReview(
    owner: string,
    repo: string,
    prNumber: number,
    model: string
  ): Promise<ReviewReport> {
    const orchestratorPrompt = buildOrchestratorPrompt(owner, repo, prNumber);

    // Register subagents with exact routing names
    const agents: Record<string, AgentDefinition> = {
      'code-quality-analyzer': codeQualityAnalyzer,
      'test-coverage-analyzer': testCoverageAnalyzer,
      'refactoring-suggester': refactoringSuggester
    };

    // Iterate through query results to find structured output
    for await (const message of query({
      prompt: orchestratorPrompt,
      options: {
        // Subagent routing
        agents,
        // Explicit least-privilege allowlist for orchestration and registered subagents
        allowedTools: [
          'Task',
          'Skill',
          'Read',
          'Grep',
          'Glob',
          'mcp__github__*',
          'mcp__eslint__*'
        ],
        // Load project settings so .claude skills are available
        settingSources: ['project'],
        // Deny any tool not explicitly allowlisted instead of prompting
        permissionMode: 'dontAsk',
        // Model from environment
        model,
        // Structured output configuration
        outputFormat: {
          type: 'json_schema',
          schema: ReviewReportJSONSchema
        },
        // Max turns for multi-agent coordination (fetch PR, run 3 subagents, aggregate)
        maxTurns: 20,
        // MCP server configurations for GitHub access
        mcpServers: mcpServersConfig
      }
    })) {
      // Check for successful result with structured output
      if (
        message.type === 'result' &&
        message.subtype === 'success' &&
        message.structured_output
      ) {
        // Runtime validation using safeParse
        const validation = ReviewReportSchema.safeParse(message.structured_output);
        if (!validation.success) {
          throw new ReviewError(
            `Structured output validation failed: ${validation.error.message}`,
            ErrorCodes.VALIDATION_FAILED,
            { errors: validation.error.errors }
          );
        }
        return validation.data;
      }

      // Handle explicit orchestration failures
      if (message.type === 'result' && message.subtype !== 'success') {
        throw new ReviewError(
          `Orchestration failed with status: ${message.subtype}`,
          ErrorCodes.STRUCTURED_OUTPUT_FAILED,
          { subtype: message.subtype }
        );
      }
    }

    // If we exit the for await loop without returning, no valid output was produced
    throw new ReviewError(
      'Orchestration completed without producing a valid review report',
      ErrorCodes.STRUCTURED_OUTPUT_FAILED,
      { reason: 'No success message with structured_output received' }
    );
  }
}
