/**
 * A queued finder's music app refused the call for a reason that isn't the song's, such as a spent quota.
 * Its line takes it as no call made: the look isn't failed, and the bop is asked about again on its
 * next look.
 */
export class NotAnswered extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotAnswered";
  }
}
