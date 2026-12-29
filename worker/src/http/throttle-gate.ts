import type { SharedCache } from "../lib/types";

/** Mirrored in the data centre's cache, so a fresh isolate doesn't rediscover the throttle with a wasted call. */
export class ThrottleGate {
  private until = 0;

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
      // Without the shared copy, the isolate's own memory decides.
    }
    return true;
  }

  /** The newest refusal counts, even when its wait ends before the last one's. */
  async close(now: number, seconds: number): Promise<void> {
    this.until = now + seconds * 1000;
    try {
      await this.sharedCache()?.put(
        this.key,
        new Response(String(this.until), { headers: { "Cache-Control": `max-age=${Math.ceil(seconds)}` } }),
      );
    } catch {
      // See isOpen.
    }
  }
}
