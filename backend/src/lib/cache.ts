/**
 * Small in-memory cache with a time limit and shared in-flight requests.
 *
 * On Vercel this lives only as long as one warm function instance. It is an
 * extra layer below the CDN cache, never a store the app depends on.
 */
export class TtlCache<T> {
  private entries = new Map<string, { value: T; expiresAt: number }>();
  private pending = new Map<string, Promise<T>>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 200,
    private readonly now: () => number = Date.now,
  ) {}

  async getOrLoad(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.entries.get(key);
    if (hit && hit.expiresAt > this.now()) return hit.value;

    const running = this.pending.get(key);
    if (running) return running;

    const request = load()
      .then(value => {
        this.entries.delete(key);
        this.entries.set(key, { value, expiresAt: this.now() + this.ttlMs });
        if (this.entries.size > this.maxEntries) {
          this.entries.delete(this.entries.keys().next().value!);
        }
        return value;
      })
      .finally(() => this.pending.delete(key));
    this.pending.set(key, request);
    return request;
  }
}
