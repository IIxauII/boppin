import { NotAnswered } from "./not-answered";

export class BudgetSpent extends NotAnswered {
  constructor(message: string) {
    super(message);
    this.name = "BudgetSpent";
  }
}
