import * as Q from '../src/audio/queue';

const last = () => 0.999;

describe('queue', () => {
  const base = Q.startQueue(['a', 'b', 'c', 'd'], 'b', false);

  test('starts at the chosen track and drops duplicates', () => {
    expect(Q.startQueue(['a', 'b', 'a'], 'b', false)).toEqual({
      order: ['a', 'b'],
      original: ['a', 'b'],
      currentId: 'b',
      shuffled: false,
    });
    expect(Q.startQueue([], undefined, true).currentId).toBeNull();
  });

  test('shuffling keeps the current track first and turning it off restores the order', () => {
    const on = Q.setShuffled(base, true, () => 0);
    expect(on.order[0]).toBe('b');
    expect([...on.order].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(Q.setShuffled(on, false).order).toEqual(['a', 'b', 'c', 'd']);
    expect(Q.setShuffled(on, false).currentId).toBe('b');
  });

  test('a shuffled start plays every track once', () => {
    const q = Q.startQueue(['a', 'b', 'c'], undefined, true, last);
    expect(q.currentId).toBe(q.order[0]);
    expect([...q.order].sort()).toEqual(['a', 'b', 'c']);
  });

  test('play next moves an existing track instead of repeating it', () => {
    expect(Q.playNext(base, ['d', 'x']).order).toEqual(['a', 'b', 'd', 'x', 'c']);
    expect(Q.playNext(base, ['b']).order).toEqual(base.order);
  });

  test('adds, removes, moves and clears', () => {
    expect(Q.addToEnd(base, ['a', 'z']).order).toEqual(['b', 'c', 'd', 'a', 'z']);
    expect(Q.removeFromQueue(base, 'c').order).toEqual(['a', 'b', 'd']);
    expect(Q.removeFromQueue(base, 'b')).toBe(base);
    expect(Q.moveInQueue(base, 'd', -1).order).toEqual(['a', 'b', 'd', 'c']);
    expect(Q.moveInQueue(base, 'd', 1)).toBe(base);
    expect(Q.clearUpcoming(base).order).toEqual(['a', 'b']);
  });
});
