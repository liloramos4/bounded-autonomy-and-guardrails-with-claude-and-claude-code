import { describe, expect, it } from 'vitest';

import { ReportGenerator } from '../src/utils/report-generator.js';
import type { ReviewReport } from '../src/types/index.js';

function makeReport(
  owner: string,
  repo: string,
  number: number
): ReviewReport {
  return {
    pullRequest: {
      owner,
      repo,
      number
    },
    fileReviews: [],
    summary: {
      totalFiles: 0,
      overallScore: 100,
      criticalIssues: 0,
      highPriorityTests: 0,
      refactoringOpportunities: 0
    },
    recommendations: [],
    metadata: {
      analyzedAt: '2026-12-03T12:00:00Z',
      duration: 1234,
      agentVersions: {
        'code-quality-analyzer': '1.0',
        'test-coverage-analyzer': '1.0',
        'refactoring-suggester': '1.0'
      }
    }
  };
}

describe('ReportGenerator pull request identity', () => {
  it('includes repository and PR number in Markdown', () => {
    const generator = new ReportGenerator();
    const report = makeReport(
      'udacity',
      'cd14715-simple-todo-app',
      2
    );

    const markdown = generator.generateMarkdownReport(report);

    expect(markdown).toContain(
      '**Repository:** udacity/cd14715-simple-todo-app'
    );
    expect(markdown).toContain('**Pull Request:** #2');
  });

  it('includes repository and PR number in HTML', () => {
    const generator = new ReportGenerator();
    const report = makeReport(
      'udacity',
      'cd14715-simple-todo-app',
      2
    );

    const html = generator.generateHTMLReport(report);

    expect(html).toContain(
      '<strong>Repository:</strong> udacity/cd14715-simple-todo-app'
    );
    expect(html).toContain(
      '<strong>Pull Request:</strong> #2'
    );
    expect(html).toContain(
      '<title>Code Review Report - udacity/cd14715-simple-todo-app PR #2</title>'
    );
  });

  it('renders identity dynamically rather than hardcoding PR #2', () => {
    const generator = new ReportGenerator();
    const report = makeReport(
      'example-owner',
      'another-repository',
      37
    );

    const markdown = generator.generateMarkdownReport(report);
    const html = generator.generateHTMLReport(report);

    expect(markdown).toContain(
      '**Repository:** example-owner/another-repository'
    );
    expect(markdown).toContain(
      '**Pull Request:** #37'
    );

    expect(html).toContain(
      '<strong>Repository:</strong> example-owner/another-repository'
    );
    expect(html).toContain(
      '<strong>Pull Request:</strong> #37'
    );

    expect(markdown).not.toContain(
      'udacity/cd14715-simple-todo-app'
    );
    expect(html).not.toContain(
      'udacity/cd14715-simple-todo-app'
    );
  });
});
