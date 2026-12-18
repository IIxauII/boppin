export class NotAnswered extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotAnswered";
  }
}
