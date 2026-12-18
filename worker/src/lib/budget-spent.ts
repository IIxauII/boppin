import { NotAnswered } from "./not-answered";

/**
 * The music app says its own budget for the day is spent, while its line's count still allows the call:
 * the line takes it as no call made and asks the finder's `whenBudgetSpent` in the same turn.
 */
export class BudgetSpent extends NotAnswered {
  constructor(message: string) {
    super(message);
    this.name = "BudgetSpent";
  }
}
