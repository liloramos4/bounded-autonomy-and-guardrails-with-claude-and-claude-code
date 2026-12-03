import * as dotenv from 'dotenv';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { CodeReviewOrchestrator } from './orchestrator.js';
import {
  ReportGenerator,
  formatError
} from './utils/index.js';

// Load environment variables
dotenv.config();

/**
 * Main entry point for the Claude Multi-Agent Code Review System
 * Usage: npm run dev -- <owner> <repo> <pr-number>
 */
async function main(): Promise<void> {
  const [owner, repo, prStr] = process.argv.slice(2);

  // Validate command-line arguments.
  if (!owner || !repo || !prStr) {
    console.error(
      'Usage: npm run dev -- <owner> <repo> <pr-number>'
    );
    process.exitCode = 1;
    return;
  }

  const prNumber = Number.parseInt(prStr, 10);

  if (
    !Number.isInteger(prNumber) ||
    prNumber <= 0 ||
    String(prNumber) !== prStr
  ) {
    console.error('PR number must be a positive integer.');
    process.exitCode = 1;
    return;
  }

  // Either Anthropic API credentials or a complete AWS Bedrock
  // credential set must be configured.
  const hasAnthropicAPI = Boolean(process.env.ANTHROPIC_API_KEY);

  const hasAWSAccessKey = Boolean(process.env.AWS_ACCESS_KEY_ID);
  const hasAWSSecretKey = Boolean(process.env.AWS_SECRET_ACCESS_KEY);
  const hasAWSRegion = Boolean(process.env.AWS_REGION);

  const hasAnyAWSCredentials =
    hasAWSAccessKey || hasAWSSecretKey || hasAWSRegion;

  const hasCompleteAWSCredentials =
    hasAWSAccessKey && hasAWSSecretKey && hasAWSRegion;

  if (!hasAnthropicAPI && !hasCompleteAWSCredentials) {
    if (hasAnyAWSCredentials) {
      console.error(
        'Incomplete AWS Bedrock authentication. ' +
        'Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and AWS_REGION.'
      );
    } else {
      console.error(
        'Authentication required. Configure either ANTHROPIC_API_KEY ' +
        'or AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY + AWS_REGION.'
      );
    }

    process.exitCode = 1;
    return;
  }

  if (hasAnthropicAPI) {
    console.log('Using Anthropic API authentication.');
  } else {
    console.log('Using AWS Bedrock authentication.');
  }

  if (!process.env.ANTHROPIC_MODEL) {
    console.error(
      'ANTHROPIC_MODEL is required. ' +
      'Set it to a valid model identifier for your authentication provider.'
    );
    process.exitCode = 1;
    return;
  }

  try {
    const orchestrator = new CodeReviewOrchestrator();

    const report = await orchestrator.reviewPullRequest(
      owner,
      repo,
      prNumber
    );

    const generator = new ReportGenerator();

    const reportsDirectory = join(process.cwd(), 'reports');
    await mkdir(reportsDirectory, { recursive: true });

    const safeOwner = owner.replace(/[^a-zA-Z0-9._-]/g, '_');
    const safeRepo = repo.replace(/[^a-zA-Z0-9._-]/g, '_');
    const baseName = `${safeOwner}_${safeRepo}_${prNumber}`;

    const jsonPath = join(
      reportsDirectory,
      `${baseName}.json`
    );
    const markdownPath = join(
      reportsDirectory,
      `${baseName}.md`
    );
    const htmlPath = join(
      reportsDirectory,
      `${baseName}.html`
    );

    await Promise.all([
      writeFile(
        jsonPath,
        generator.generateJSONReport(report),
        'utf8'
      ),
      writeFile(
        markdownPath,
        generator.generateMarkdownReport(report),
        'utf8'
      ),
      writeFile(
        htmlPath,
        generator.generateHTMLReport(report),
        'utf8'
      ),
    ]);

    console.log('Code review completed successfully.');
    console.log(`JSON report: ${jsonPath}`);
    console.log(`Markdown report: ${markdownPath}`);
    console.log(`HTML report: ${htmlPath}`);
  } catch (error) {
    console.error(`Code review failed: ${formatError(error)}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(`Fatal error: ${formatError(error)}`);
  process.exitCode = 1;
});
