export class ThrottledError extends Error {
  readonly retryAfterSeconds: number;

  constructor(musicApp: string, status: number, retryAfterSeconds: number) {
    super(`${musicApp} throttled the request (${status})`);
    this.name = "ThrottledError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
