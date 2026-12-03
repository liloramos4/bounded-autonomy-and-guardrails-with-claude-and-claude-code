import { describe, expect, it } from 'vitest';

import {
  RateLimiter,
  withRateLimit
} from '../src/utils/rate-limiter.js';

describe('RateLimiter', () => {
  it('starts with an empty status', () => {
    const limiter = new RateLimiter();

    expect(limiter.getStatus()).toMatchObject({
      activeRequests: 0,
      requestsInWindow: 0,
      tokensInWindow: 0
    });
  });

  it('accepts custom limits through the public constructor', () => {
    const limiter = new RateLimiter({
      maxRequestsPerMinute: 2,
      maxTokensPerMinute: 100,
      maxConcurrent: 1
    });

    const status = limiter.getStatus();

    expect(status.availableRequests).toBe(2);
    expect(status.availableTokens).toBe(100);
  });

  it('records acquire and release through public APIs', async () => {
    const limiter = new RateLimiter({
      maxRequestsPerMinute: 10,
      maxTokensPerMinute: 1000,
      maxConcurrent: 2
    });

    expect(limiter.canProceed(100)).toBe(true);

    await limiter.acquire(100);

    expect(limiter.getStatus()).toMatchObject({
      activeRequests: 1,
      requestsInWindow: 1,
      tokensInWindow: 100
    });

    limiter.release();

    expect(limiter.getStatus().activeRequests).toBe(0);
  });

  it('blocks canProceed when token budget would be exceeded', async () => {
    const limiter = new RateLimiter({
      maxRequestsPerMinute: 10,
      maxTokensPerMinute: 100,
      maxConcurrent: 2
    });

    await limiter.acquire(80);

    expect(limiter.canProceed(21)).toBe(false);
    expect(limiter.canProceed(20)).toBe(true);

    limiter.release();
  });

  it('blocks canProceed when concurrency is full', async () => {
    const limiter = new RateLimiter({
      maxRequestsPerMinute: 10,
      maxTokensPerMinute: 1000,
      maxConcurrent: 1
    });

    await limiter.acquire(10);

    expect(limiter.canProceed(10)).toBe(false);

    limiter.release();

    expect(limiter.canProceed(10)).toBe(true);
  });

  it('withRateLimit always releases after success', async () => {
    const limiter = new RateLimiter({
      maxRequestsPerMinute: 10,
      maxTokensPerMinute: 1000,
      maxConcurrent: 1
    });

    const result = await withRateLimit(
      limiter,
      async () => 'ok',
      10
    );

    expect(result).toBe('ok');
    expect(limiter.getStatus().activeRequests).toBe(0);
  });

  it('withRateLimit releases even when the operation fails', async () => {
    const limiter = new RateLimiter({
      maxRequestsPerMinute: 10,
      maxTokensPerMinute: 1000,
      maxConcurrent: 1
    });

    await expect(
      withRateLimit(
        limiter,
        async () => {
          throw new Error('boom');
        },
        10
      )
    ).rejects.toThrow('boom');

    expect(limiter.getStatus().activeRequests).toBe(0);
  });
});
