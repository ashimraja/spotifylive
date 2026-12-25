/**
 * Pure queue operations. A queue holds each track once: queuing a track that is
 * already there moves it. `original` remembers the unshuffled order.
 */
export interface QueueState {
  order: string[];
  original: string[];
  currentId: string | null;
  shuffled: boolean;
}

export const emptyQueue: QueueState = { order: [], original: [], currentId: null, shuffled: false };

export type Random = () => number;

export function shuffleList<T>(list: readonly T[], random: Random = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function startQueue(ids: string[], startId: string | undefined, shuffled: boolean, random?: Random): QueueState {
  const original = [...new Set(ids)];
  if (original.length === 0) return { ...emptyQueue, shuffled };
  if (!shuffled) {
    return { order: original, original, currentId: startId ?? original[0]!, shuffled };
  }
  const first = startId ?? shuffleList(original, random)[0]!;
  const rest = shuffleList(
    original.filter(id => id !== first),
    random,
  );
  return { order: [first, ...rest], original, currentId: first, shuffled };
}

export function setShuffled(q: QueueState, shuffled: boolean, random?: Random): QueueState {
  if (shuffled === q.shuffled) return q;
  if (!shuffled) return { ...q, order: q.original, shuffled };
  const rest = shuffleList(
    q.order.filter(id => id !== q.currentId),
    random,
  );
  return { ...q, order: q.currentId ? [q.currentId, ...rest] : rest, shuffled };
}

function placeAfter(list: string[], anchor: string | null, ids: string[]): string[] {
  const without = list.filter(id => !ids.includes(id));
  const at = anchor === null ? -1 : without.indexOf(anchor);
  return [...without.slice(0, at + 1), ...ids, ...without.slice(at + 1)];
}

const addable = (q: QueueState, ids: string[]) => [...new Set(ids)].filter(id => id !== q.currentId);

export function playNext(q: QueueState, ids: string[]): QueueState {
  const add = addable(q, ids);
  return { ...q, order: placeAfter(q.order, q.currentId, add), original: placeAfter(q.original, q.currentId, add) };
}

export function addToEnd(q: QueueState, ids: string[]): QueueState {
  const add = addable(q, ids);
  const append = (list: string[]) => [...list.filter(id => !add.includes(id)), ...add];
  return { ...q, order: append(q.order), original: append(q.original) };
}

/** The current track cannot be removed; skip it instead. */
export function removeFromQueue(q: QueueState, id: string): QueueState {
  if (id === q.currentId) return q;
  return { ...q, order: q.order.filter(x => x !== id), original: q.original.filter(x => x !== id) };
}

export function moveInQueue(q: QueueState, id: string, offset: -1 | 1): QueueState {
  const from = q.order.indexOf(id);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= q.order.length) return q;
  const order = [...q.order];
  [order[from], order[to]] = [order[to]!, order[from]!];
  return { ...q, order, original: q.shuffled ? q.original : order };
}

export function clearUpcoming(q: QueueState): QueueState {
  const keep = new Set(q.order.slice(0, q.order.indexOf(q.currentId ?? '') + 1));
  return { ...q, order: q.order.filter(id => keep.has(id)), original: q.original.filter(id => keep.has(id)) };
}
