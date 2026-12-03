import { describe, expect, it } from 'vitest';

import {
  CodeQualityResultSchema,
  TestCoverageResultSchema,
  RefactoringSuggestionSchema,
  ReviewReportSchema,
  ReviewReportJSONSchema
} from '../src/types/index.js';

const codeQuality = {
  file: 'src/example.ts',
  issues: [
    {
      line: 10,
      severity: 'high' as const,
      category: 'security' as const,
      description: 'Unsanitized input reaches a sensitive operation.',
      suggestion: 'Validate and sanitize the input before use.'
    }
  ],
  overallScore: 80,
  summary: 'One high-severity issue found.'
};

const testCoverage = {
  file: 'src/example.ts',
  hasTests: true,
  testFiles: ['tests/example.test.ts'],
  untestedPaths: [
    {
      type: 'edge-case' as const,
      location: 'parseInput empty-input branch',
      priority: 'high' as const,
      reasoning: 'The empty-input behavior is not asserted.',
      suggestedTest: 'Call parseInput with an empty string and assert the expected fallback.'
    }
  ],
  coverageEstimate: 75,
  summary: 'Core behavior is tested but an edge case is missing.'
};

const refactorings = {
  file: 'src/example.ts',
  suggestions: [
    {
      type: 'extract-function' as const,
      location: 'processRequest lines 20-40',
      impact: 'medium' as const,
      description: 'Extract validation into a dedicated function.',
      before: 'function processRequest() { /* validation + processing */ }',
      after: 'function validateRequest() { /* validation */ }',
      benefits: 'Separates responsibilities and improves testability.'
    }
  ],
  summary: 'One extraction opportunity identified.'
};

const validReport = {
  pullRequest: {
    owner: 'octocat',
    repo: 'Hello-World',
    number: 1
  },
  fileReviews: [
    {
      file: 'src/example.ts',
      codeQuality,
      testCoverage,
      refactorings
    }
  ],
  summary: {
    totalFiles: 1,
    overallScore: 80,
    criticalIssues: 0,
    highPriorityTests: 1,
    refactoringOpportunities: 1
  },
  recommendations: [
    {
      priority: 'high' as const,
      category: 'security',
      description: 'Address input validation before merge.',
      files: ['src/example.ts']
    }
  ],
  metadata: {
    analyzedAt: '2026-12-01T12:00:00.000Z',
    duration: 1234,
    agentVersions: {
      'code-quality-analyzer': 'inherit'
    }
  }
};

describe('Zod analysis schemas', () => {
  it('accepts valid CodeQualityResult data', () => {
    expect(() => CodeQualityResultSchema.parse(codeQuality)).not.toThrow();
  });

  it('accepts boundary quality scores 0 and 100', () => {
    expect(CodeQualityResultSchema.parse({
      ...codeQuality,
      overallScore: 0
    }).overallScore).toBe(0);

    expect(CodeQualityResultSchema.parse({
      ...codeQuality,
      overallScore: 100
    }).overallScore).toBe(100);
  });

  it('rejects quality scores outside 0..100', () => {
    expect(() => CodeQualityResultSchema.parse({
      ...codeQuality,
      overallScore: -1
    })).toThrow();

    expect(() => CodeQualityResultSchema.parse({
      ...codeQuality,
      overallScore: 101
    })).toThrow();
  });

  it('rejects invalid severity/category values', () => {
    const invalid = {
      ...codeQuality,
      issues: [{
        ...codeQuality.issues[0],
        severity: 'extreme'
      }]
    };

    expect(() => CodeQualityResultSchema.parse(invalid)).toThrow();
  });

  it('accepts empty issue arrays', () => {
    const parsed = CodeQualityResultSchema.parse({
      ...codeQuality,
      issues: []
    });

    expect(parsed.issues).toEqual([]);
  });

  it('validates TestCoverageResult boundaries', () => {
    expect(TestCoverageResultSchema.parse({
      ...testCoverage,
      coverageEstimate: 0
    }).coverageEstimate).toBe(0);

    expect(TestCoverageResultSchema.parse({
      ...testCoverage,
      coverageEstimate: 100
    }).coverageEstimate).toBe(100);

    expect(() => TestCoverageResultSchema.parse({
      ...testCoverage,
      coverageEstimate: 101
    })).toThrow();
  });

  it('accepts empty test and untested-path arrays', () => {
    const parsed = TestCoverageResultSchema.parse({
      ...testCoverage,
      hasTests: false,
      testFiles: [],
      untestedPaths: []
    });

    expect(parsed.testFiles).toEqual([]);
    expect(parsed.untestedPaths).toEqual([]);
  });

  it('accepts valid refactoring data and empty suggestions', () => {
    expect(() => RefactoringSuggestionSchema.parse(refactorings)).not.toThrow();

    const parsed = RefactoringSuggestionSchema.parse({
      ...refactorings,
      suggestions: []
    });

    expect(parsed.suggestions).toEqual([]);
  });

  it('accepts a complete ReviewReport', () => {
    const parsed = ReviewReportSchema.parse(validReport);

    expect(parsed.pullRequest.number).toBe(1);
    expect(parsed.fileReviews).toHaveLength(1);
  });

  it('rejects a ReviewReport missing required fields', () => {
    const { metadata: _metadata, ...withoutMetadata } = validReport;

    expect(() => ReviewReportSchema.parse(withoutMetadata)).toThrow();
  });

  it('exports a non-empty JSON Schema with required properties', () => {
    expect(ReviewReportJSONSchema).toBeTypeOf('object');

    const serialized = JSON.stringify(ReviewReportJSONSchema);

    expect(serialized).toContain('pullRequest');
    expect(serialized).toContain('fileReviews');
    expect(serialized).toContain('summary');
    expect(serialized).toContain('recommendations');
    expect(serialized).toContain('metadata');
  });
});
