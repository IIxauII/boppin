/** A request was answered with a status that isn't an answer. The status is kept for the callers that tell some apart. */
export class AnsweredError extends Error {
  readonly status: number;

  constructor(label: string, status: number) {
    super(`${label} answered ${status}`);
    this.name = "AnsweredError";
    this.status = status;
  }
}

export function keyRejected(error: unknown): error is AnsweredError {
  return error instanceof AnsweredError && (error.status === 401 || error.status === 403);
}
