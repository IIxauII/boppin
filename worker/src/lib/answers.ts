import * as v from "valibot";
import { logError } from "./log";

/**
 * An answer that doesn't fit is sent all the same, as an installed boppin app may still read it, and Valibot's messages
 * stay out of the log, as they can quote the value.
 */
export function answerText<Schema extends v.GenericSchema>(
  endpoint: string,
  schema: Schema,
  answer: v.InferOutput<Schema>,
): string {
  const { issues } = v.safeParse(schema, answer);
  if (issues !== undefined)
    logError({ event: "unfit_answer", endpoint, fields: issues.map((issue) => v.getDotPath(issue) ?? "") });
  return JSON.stringify(answer);
}
