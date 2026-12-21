import { arrivalUrl } from "../rules/saved-music-app";
import { WAIT_RULES, type Wait } from "../rules/wait-rules";
import { atTime } from "./at-time";
import { postPaste } from "./paste-post";

export interface PasteWait {
  readonly at: () => Wait;
  readonly boxHeld: () => boolean;
  readonly move: (next: Wait) => void;
  /** Moves on, and answers whether that began another wait, which then has to be posted. */
  readonly begins: (next: Wait) => boolean;
  readonly post: () => Promise<void>;
}

export function startWait(box: string, draw: (wait: Wait) => void): PasteWait {
  let wait = WAIT_RULES.atRest(box);
  let timer = 0;
  let call: AbortController | null = null;

  function move(next: Wait): void {
    wait = next;
    clearTimeout(timer);
    const due = WAIT_RULES.due(wait);
    if (due !== null) {
      timer = atTime(due, () => {
        move(WAIT_RULES.clock(wait, performance.now()));
      });
    }
    if (wait.is !== "waiting" && call) {
      call.abort();
      call = null;
    }
    draw(wait);
  }

  function begins(next: Wait): boolean {
    const before = wait.wait;
    move(next);
    return wait.wait !== before;
  }

  async function post(): Promise<void> {
    const asked = wait.wait;
    const asking = new AbortController();
    const { signal } = asking;
    call = asking;
    const answer = await postPaste(wait.asksFor ?? "", signal);
    if (signal.aborted) return;
    call = null;
    move(WAIT_RULES.answer(wait, asked, performance.now(), answer));
    if ("bop" in answer && wait.is === "landed") location.assign(arrivalUrl(answer.id));
  }

  return { at: () => wait, boxHeld: () => WAIT_RULES.shows(wait).boxHeld, move, begins, post };
}
