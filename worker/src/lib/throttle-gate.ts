import type { SharedCache } from "../types";

/**
 * A music app's throttle, kept per isolate, not per request: it is upstream health. Mirrored in the data
 * centre's cache so a fresh isolate doesn't rediscover the throttle with a wasted call; a broken
 * cache never fails a call or a check.
 */
export class ThrottleGate {
  private until = 0;

  /** `key` is the cache key the closing time is kept under, one per music app. */
  constructor(
    private readonly key: string,
    private readonly sharedCache: () => SharedCache | null,
  ) {}

  async isOpen(now: number): Promise<boolean> {
    if (now < this.until) return false;
    try {
      const cached = await this.sharedCache()?.match(this.key);
      const until = Number((await cached?.text()) ?? "0");
      if (Number.isFinite(until) && until > now) {
        this.until = until;
        return false;
      }
    } catch {
      // The shared copy is an optimisation; without it the isolate's own memory decides.
    }
    return true;
  }

  /** Each refusal starts the wait again from when it came, shorter or longer than the last. */
  async close(now: number, seconds: number): Promise<void> {
    this.until = now + seconds * 1000;
    try {
      await this.sharedCache()?.put(
        this.key,
        new Response(String(this.until), { headers: { "Cache-Control": `max-age=${seconds}` } }),
      );
    } catch {
      // See isOpen.
    }
  }
}
