import { diff } from "node:util";
import { type Answer, isPage } from "./answer.ts";

const SHOWN_BEFORE = 40;
const SHOWN_AFTER = 120;

export function answerDifferences(main: Answer, here: Answer): string[] {
  return [
    ...(main.status === here.status ? [] : [`status: ${main.status} → ${here.status}`]),
    ...headerNames(main, here).flatMap((name) =>
      lineDifferences("header", headersNamed(name, main), headersNamed(name, here)),
    ),
    ...(isPage(main) && isPage(here) ? [] : lineDifferences("text", main.body.split("\n"), here.body.split("\n"))),
  ];
}

function headerNames(...answers: readonly Answer[]): string[] {
  const names = answers.flatMap((answer) => answer.headers.map(([name]: readonly [string, string]) => name));
  return [...new Set(names)].toSorted();
}

function headersNamed(name: string, answer: Answer): string[] {
  return answer.headers
    .filter(([one]: readonly [string, string]) => one === name)
    .flatMap(([, value]: readonly [string, string]) =>
      name === "content-security-policy" ? value.split("; ") : [value],
    )
    .map((value) => `${name}: ${value}`);
}

export function lineDifferences(kind: string, main: readonly string[], here: readonly string[]): string[] {
  const found: string[] = [];
  let gone: string[] = [];
  let added: string[] = [];
  const pair = () => {
    for (let i = 0; i < Math.max(gone.length, added.length); i++) found.push(`${kind}: ${change(gone[i], added[i])}`);
    gone = [];
    added = [];
  };
  for (const [side, line] of diff([...main], [...here])) {
    if (side === 0) pair();
    else (side === MAIN_ALONE ? gone : added).push(line);
  }
  pair();
  return found;
}

const MAIN_ALONE = 1;

function change(main: string | undefined, here: string | undefined): string {
  if (main === undefined) return `new → ${around(here ?? "", 0)}`;
  if (here === undefined) return `${around(main, 0)} → gone`;
  let at = 0;
  while (at < main.length && main[at] === here[at]) at++;
  return `${around(main, at)} → ${around(here, at)}`;
}

function around(line: string, at: number): string {
  const from = Math.max(0, at - SHOWN_BEFORE);
  const to = at + SHOWN_AFTER;
  return `${from > 0 ? "…" : ""}${line.slice(from, to)}${to < line.length ? "…" : ""}`;
}

export function reportLines(differences: ReadonlyMap<string, readonly string[]>): string[] {
  const requests = new Map<string, string[]>();
  for (const [request, found] of differences)
    for (const difference of new Set(found)) requests.set(difference, [...(requests.get(difference) ?? []), request]);
  const total = `${differences.size} ${differences.size === 1 ? "request" : "requests"}`;
  if (requests.size === 0) return [`No difference in ${total}.`];
  const differing = new Set([...requests.values()].flat()).size;
  return [
    ...[...requests].flatMap(([difference, names]: readonly [string, readonly string[]]) => [
      difference,
      ...names.map((name) => `    ${name}`),
    ]),
    `${differing} of ${total} are answered differently.`,
  ];
}
