import { describe, expect, it } from 'vitest';
import { POLL_DELAYS, previewPlan, waitForRendition, type RenditionStatus } from './previewPlan';

describe('previewPlan', () => {
  it.each([
    ['application/pdf', { viewer: 'pdf' }],
    ['image/png', { viewer: 'image' }],
    ['image/jpeg', { viewer: 'image' }],
    ['image/gif', { viewer: 'image' }],
    ['image/webp', { viewer: 'image' }],
    ['image/svg+xml', { viewer: 'image' }],
    ['image/bmp', { viewer: 'image' }],
    ['image/tiff', { viewer: 'image', rendition: 'imgpreview' }],
    ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', { viewer: 'pdf', rendition: 'pdf' }],
    ['text/plain', { viewer: 'pdf', rendition: 'pdf' }],
    ['video/mp4', { viewer: 'pdf', rendition: 'pdf' }],
    [null, { viewer: 'pdf', rendition: 'pdf' }],
  ])('%s', (mimeType, plan) => {
    expect(previewPlan({ mimeType })).toEqual(plan);
  });
});

/** Statuses answered in order (the last repeats); records requests and waits. */
function fake(statuses: RenditionStatus[], { requestFails = false } = {}) {
  const log = { checks: 0, requests: 0, slept: [] as number[] };
  const deps = {
    getStatus: async () => statuses[Math.min(log.checks++, statuses.length - 1)],
    request: async () => {
      log.requests++;
      if (requestFails) throw new Error('500');
    },
    sleep: async (ms: number) => void log.slept.push(ms),
  };
  return { deps, log };
}

describe('waitForRendition', () => {
  it('is ready at once when the rendition exists, without requesting it', async () => {
    const { deps, log } = fake(['CREATED']);
    expect(await waitForRendition(deps)).toBe('ready');
    expect(log).toEqual({ checks: 1, requests: 0, slept: [] });
  });

  it('requests a missing rendition and polls until it is created', async () => {
    const { deps, log } = fake(['NOT_CREATED', 'NOT_CREATED', 'NOT_CREATED', 'CREATED']);
    expect(await waitForRendition(deps)).toBe('ready');
    expect(log.requests).toBe(1);
    expect(log.checks).toBe(4);
    expect(log.slept).toEqual(POLL_DELAYS.slice(0, 3));
  });

  it('gives up after the bounded backoff when it never appears', async () => {
    const { deps, log } = fake(['NOT_CREATED']);
    expect(await waitForRendition(deps)).toBe('unavailable');
    expect(log.slept).toEqual(POLL_DELAYS);
    const total = POLL_DELAYS.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(30_000);
    expect(total).toBeLessThan(35_000);
    expect(Math.max(...POLL_DELAYS)).toBeLessThanOrEqual(4000);
  });

  it('is unavailable when the request fails', async () => {
    const { deps, log } = fake(['NOT_CREATED', 'CREATED'], { requestFails: true });
    expect(await waitForRendition(deps)).toBe('unavailable');
    expect(log).toEqual({ checks: 1, requests: 1, slept: [] });
  });

  it('is unavailable when the rendition does not apply or the status check fails', async () => {
    expect(await waitForRendition(fake(['unsupported']).deps)).toBe('unavailable');
    const failing = { ...fake([]).deps, getStatus: () => Promise.reject(new Error('network')) };
    expect(await waitForRendition(failing)).toBe('unavailable');
  });
});
