import { expect } from "vitest";
import theWait from "@boppin/paste/cases/the-wait.json";
import { TURNTABLE } from "../../src/turntable";
import { WAIT_RULES, type Told, type Wait } from "../../src/wait-rules";
import { eachCase, REASON, type Rule } from "./rule-case";

type Comes =
  | "the bop"
  | "a refusal"
  | "a refusal that can be tried again"
  | "no answer"
  | "Back"
  | "Try again"
  | "a change to the box"
  | "a newer paste"
  | "a tap on the record";
type WaitCase = {
  starts: "paste" | "pick" | "share" | "Claimed link" | "Claimed link, Saved music app" | null;
  then: { atS: number; comes: Comes; to?: number }[];
  atS: number;
  is: Wait["is"];
  box: string | null;
  ink: "grey" | "full" | null;
  clearButton: boolean | null;
  pickedLabel: boolean | null;
  asksFor: string | null;
  note: "the reason" | "musicAppNotAnswering" | null;
  tryAgain: boolean;
  told: (Told | "boppinTakingAWhile" | "openingIn")[];
  turnsPerMinute: number | null;
};

// The cases name what the box holds and what a wait asks for, and those words are the texts here.
eachCase(
  "the wait (the-wait.json)",
  theWait as Rule<WaitCase>,
  ({ starts, then, atS }) =>
    `${starts ?? "no wait"}${then.map(({ atS: at, comes, to }) => `, ${comes}${to === undefined ? "" : ` to wait ${to}`} at ${at} s`).join("")}, at ${atS} s`,
  ({ starts, then, atS, ...holds }) => {
    let wait = WAIT_RULES.atRest("");
    if (starts === "paste") wait = WAIT_RULES.start(wait, 0, "the paste", "the paste", null);
    if (starts === "pick")
      wait = WAIT_RULES.start(
        WAIT_RULES.atRest("the typed words"),
        0,
        "the typed words",
        "the pick",
        "the pick's cover",
      );
    let tapped = false;
    for (const { atS: at, comes, to } of then) {
      const now = at * 1000;
      wait = WAIT_RULES.clock(wait, now);
      const answeringWait = to ?? wait.wait;
      if (comes === "the bop") wait = WAIT_RULES.answer(wait, answeringWait, now, { bop: true });
      else if (comes === "a refusal" || comes === "a refusal that can be tried again")
        wait = WAIT_RULES.answer(wait, answeringWait, now, { refused: REASON, canRetry: comes !== "a refusal" });
      else if (comes === "no answer") wait = WAIT_RULES.answer(wait, answeringWait, now, { noAnswer: true });
      else if (comes === "Back") wait = WAIT_RULES.back(wait);
      else if (comes === "Try again") wait = WAIT_RULES.tryAgain(wait, now);
      else if (comes === "a change to the box") wait = WAIT_RULES.changed(wait, "the changed text");
      else if (comes === "a newer paste")
        wait = WAIT_RULES.start(wait, now, "the newer paste", "the newer paste", null);
      else tapped = !tapped;
    }
    wait = WAIT_RULES.clock(wait, atS * 1000);
    const shows = WAIT_RULES.shows(wait);
    const box = wait.box === "" ? "nothing" : wait.box;
    const says = shows.note?.says ?? null;
    expect({
      is: wait.is,
      box,
      ink: box === "nothing" ? null : shows.boxHeld ? "grey" : "full",
      clearButton: shows.clearButton,
      pickedLabel: shows.label === "the pick's cover",
      asksFor: shows.waiting ? wait.asksFor : null,
      note: says === null ? null : typeof says === "string" ? says : says.reason,
      tryAgain: shows.note?.tryAgain ?? false,
      told: wait.told,
      turnsPerMinute: TURNTABLE.turnsPerMinute({ waiting: shows.waiting, tapped, hovered: false }),
    }).toEqual(holds);
  },
);
