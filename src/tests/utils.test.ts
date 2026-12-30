/**
 * L1 Tests — Utility Functions
 * Pure unit tests, no DOM needed.
 */

import { describe, it, expect } from 'vitest';
import { formatDate, formatTime, generateMeetingId, createJitsiLink, buildDirectJitsiUrl } from '../lib/utils';

describe('formatDate', () => {
  it('formats a valid ISO date string', () => {
    const result = formatDate('2026-11-15T10:00:00Z');
    expect(result).toBeTruthy();
    expect(typeof result).toBe('string');
  });

  it('returns a fallback for null/undefined', () => {
    expect(formatDate(null as any)).toBeTruthy();
    expect(formatDate(undefined as any)).toBeTruthy();
  });
});

describe('formatTime', () => {
  it('formats a valid ISO date string to time', () => {
    const result = formatTime('2026-11-15T10:30:00Z');
    expect(result).toBeTruthy();
    expect(typeof result).toBe('string');
  });
});

describe('generateMeetingId', () => {
  it('generates a 5-character uppercase alphanumeric ID', () => {
    const id = generateMeetingId();
    expect(id).toHaveLength(5);
    expect(/^[A-Z0-9]+$/.test(id)).toBe(true);
  });

  it('generates unique IDs on each call', () => {
    const ids = new Set(Array.from({ length: 100 }, () => generateMeetingId()));
    expect(ids.size).toBeGreaterThan(90);
  });
});

describe('createJitsiLink', () => {
  it('creates a clean Jitsi URL with medieasy room prefix', () => {
    const link = createJitsiLink('ABC12');
    expect(link).toBe('https://meet.ffmuc.net/medieasy-ABC12');
    expect(link).not.toContain('#');
  });

  it('URL starts with https', () => {
    const link = createJitsiLink('XYZ99');
    expect(link.startsWith('https://')).toBe(true);
  });
});

describe('buildDirectJitsiUrl', () => {
  it('rewrites legacy meet.jit.si links and strips deprecated hash flags', () => {
    const legacy = 'https://meet.jit.si/MEURD#config.prejoinPageEnabled=false';
    expect(buildDirectJitsiUrl(legacy)).toBe('https://meet.ffmuc.net/medieasy-MEURD');
  });

  it('strips hash flags from existing ffmuc links', () => {
    expect(buildDirectJitsiUrl('https://meet.ffmuc.net/medieasy-ABC12#config.prejoinPageEnabled=false'))
      .toBe('https://meet.ffmuc.net/medieasy-ABC12');
  });
});
