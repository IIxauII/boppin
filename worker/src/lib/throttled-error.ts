/** A music app answered with a rate limit; the caller should fall back, not fail. */
export class ThrottledError extends Error {
  readonly retryAfterSeconds: number;

  constructor(musicApp: string, status: number, retryAfterSeconds: number) {
    super(`${musicApp} throttled the request (${status})`);
    this.name = "ThrottledError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
