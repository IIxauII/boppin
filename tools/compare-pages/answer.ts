import { field } from "../json.ts";

export interface Answer {
  readonly name: string;
  readonly url: string;
  readonly status: number;
  readonly headers: ReadonlyArray<readonly [name: string, value: string]>;
  readonly body: string;
}

const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

function text(value: unknown, key: string): string {
  const found = field(value, key);
  if (typeof found !== "string") throw new TypeError(`an answer without its ${key}`);
  return found;
}

/** The report is vitest's, as `worker/test/compare-pages/answers.ts` can write no file from the Workers runtime. */
export function answersIn(report: unknown): Map<string, Answer> {
  const tests = list(field(report, "testResults")).flatMap((file) => list(field(file, "assertionResults")));
  if (tests.length === 0) throw new Error("the report holds no answers");
  return new Map(
    tests.map((test) => {
      const answer = field(field(test, "meta"), "answer");
      if (answer === undefined || field(test, "status") !== "passed")
        throw new Error(`no answer to ${text(test, "title")}: ${list(field(test, "failureMessages")).join("\n")}`);
      const read = withoutNonce({
        name: text(answer, "name"),
        url: text(answer, "url"),
        status: Number(field(answer, "status")),
        headers: list(field(answer, "headers")).map((header) => [text(header, "0"), text(header, "1")]),
        body: text(answer, "body"),
      });
      return [read.name, read];
    }),
  );
}

export function headerOf(answer: Answer, name: string): string | undefined {
  return answer.headers.find(([one]: readonly [string, string]) => one === name)?.[1];
}

export function isPage(answer: Answer): boolean {
  return headerOf(answer, "content-type")?.startsWith("text/html") === true;
}

/** Only the nonce the policy names: a page that carries another one is broken, and has to show. */
function withoutNonce(answer: Answer): Answer {
  const nonce = /'nonce-([^']+)'/u.exec(headerOf(answer, "content-security-policy") ?? "")?.[1];
  if (nonce === undefined) return answer;
  const even = (value: string) => value.replaceAll(nonce, "NONCE");
  return {
    ...answer,
    headers: answer.headers.map(([name, value]: readonly [string, string]) => [name, even(value)]),
    body: even(answer.body),
  };
}
