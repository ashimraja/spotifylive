import { describe, expect, it } from 'vitest';
import { TtlCache } from '../src/lib/cache.js';
import { nextPacificMidnight } from '../src/lib/pacificMidnight.js';
import { parseDuration } from '../src/lib/youtube.js';

describe('parseDuration', () => {
  it.each([
    ['PT3M5S', 185], ['PT1H2M3S', 3723], ['P1DT1S', 86401], ['PT45S', 45],
    ['P0D', null], ['PT0S', null], ['nonsense', null], [undefined, null],
  ])('%s is %s', (iso, seconds) => expect(parseDuration(iso)).toBe(seconds));
});

describe('nextPacificMidnight', () => {
  it.each([
    ['winter', '2026-12-25T15:00:00Z', '2026-12-26T08:00:00.000Z'],
    ['summer', '2026-07-01T15:00:00Z', '2026-07-02T07:00:00.000Z'],
    ['just before', '2026-12-26T07:59:59Z', '2026-12-26T08:00:00.000Z'],
    ['exactly at', '2026-12-26T08:00:00Z', '2026-12-27T08:00:00.000Z'],
    ['the day clocks go back', '2026-11-01T08:00:00Z', '2026-11-02T08:00:00.000Z'],
    ['month end', '2026-12-31T20:00:00Z', '2027-01-01T08:00:00.000Z'],
  ])('%s', (_name, now, expected) => {
    expect(nextPacificMidnight(new Date(now)).toISOString()).toBe(expected);
  });
});

describe('TtlCache', () => {
  it('shares a request in flight, expires entries and drops the oldest', async () => {
    let now = 0;
    let loads = 0;
    const cache = new TtlCache<number>(100, 2, () => now);
    const load = async () => ++loads;
    expect(await Promise.all([cache.getOrLoad('a', load), cache.getOrLoad('a', load)])).toEqual([1, 1]);
    now = 101;
    expect(await cache.getOrLoad('a', load)).toBe(2);
    await cache.getOrLoad('b', load);
    await cache.getOrLoad('c', load);
    expect(await cache.getOrLoad('a', load)).toBe(5);
  });
});
