import { describe, expect, it } from 'vitest';

import {
  ErrorCodes,
  ReviewError,
  withRetry,
  withTimeout
} from '../src/utils/error-handler.js';

describe('withRetry', () => {
  it('returns immediately when the operation succeeds', async () => {
    let attempts = 0;

    const result = await withRetry(async () => {
      attempts += 1;
      return 'ok';
    }, 3, 0);

    expect(result).toBe('ok');
    expect(attempts).toBe(1);
  });

  it('retries transient failures and eventually succeeds', async () => {
    let attempts = 0;

    const result = await withRetry(async () => {
      attempts += 1;

      if (attempts < 3) {
        throw new Error('temporary');
      }

      return 'recovered';
    }, 3, 0);

    expect(result).toBe('recovered');
    expect(attempts).toBe(3);
  });

  it('uses maxRetries as retries after the initial attempt', async () => {
    let attempts = 0;

    await expect(
      withRetry(async () => {
        attempts += 1;
        throw new Error('always fails');
      }, 2, 0)
    ).rejects.toMatchObject({
      code: ErrorCodes.RETRY_EXHAUSTED
    });

    expect(attempts).toBe(3);
  });

  it('rethrows the original error when shouldRetry returns false', async () => {
    const original = new ReviewError(
      'deterministic',
      ErrorCodes.VALIDATION_FAILED
    );

    let attempts = 0;

    try {
      await withRetry(
        async () => {
          attempts += 1;
          throw original;
        },
        3,
        0,
        { shouldRetry: () => false }
      );

      throw new Error('Expected withRetry to throw');
    } catch (error) {
      expect(error).toBe(original);
    }

    expect(attempts).toBe(1);
  });

  it('throws RETRY_EXHAUSTED after retryable failures are exhausted', async () => {
    await expect(
      withRetry(
        async () => {
          throw new Error('transient');
        },
        1,
        0,
        { shouldRetry: () => true }
      )
    ).rejects.toMatchObject({
      code: ErrorCodes.RETRY_EXHAUSTED
    });
  });
});

describe('withTimeout', () => {
  it('returns a fast operation result', async () => {
    await expect(
      withTimeout(async () => 'fast', 100)
    ).resolves.toBe('fast');
  });

  it('throws AGENT_TIMEOUT with timeout metadata', async () => {
    try {
      await withTimeout(
        () => new Promise<string>(resolve => {
          setTimeout(() => resolve('late'), 50);
        }),
        5,
        'Too slow'
      );

      throw new Error('Expected timeout');
    } catch (error) {
      expect(error).toBeInstanceOf(ReviewError);

      const reviewError = error as ReviewError;

      expect(reviewError.code).toBe(ErrorCodes.AGENT_TIMEOUT);
      expect(reviewError.metadata).toEqual({ timeoutMs: 5 });
      expect(reviewError.message).toBe('Too slow');
    }
  });
});
