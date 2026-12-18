/** TIDAL's official API, asked with a client-credentials token. */
import { AnsweredError, ThrottledError } from "../lib/errors";
import { ask, type Answer } from "../lib/http";
import { field } from "../lib/json";
import type { SecretValues } from "../secrets";
import type { Fetcher, SharedCache } from "../types";

const TOKEN_URL = "https://auth.tidal.com/v1/oauth2/token";
const API = "https://openapi.tidal.com/v2";
/** A token this close to its end isn't used: a look that started with it may still be asking. */
const TOKEN_MARGIN_MS = 5 * 60 * 1000;
/** A look has 30 s for every finder; TIDAL asks for 4. */
const MAX_WAIT_SECONDS = 5;

export interface TidalAccessDeps {
  readonly now: () => number;
  readonly sharedCache: () => SharedCache | null;
  readonly sleep?: (ms: number) => Promise<void>;
}

interface Token {
  /** A token belongs to the client it was fetched for: a changed secret mustn't keep the old one. */
  readonly clientId: string;
  readonly value: string;
  readonly expiresAt: number;
}

const mirrorKey = (clientId: string): string => `https://tidal.boppin.invalid/token/${encodeURIComponent(clientId)}`;

/** Holds the token, so one instance serves an isolate's life. */
export class TidalApi {
  private held: Token | null = null;

  constructor(private readonly deps: TidalAccessDeps) {}

  /** The answer's body. Throws when TIDAL fails or refuses; only a `patient` caller waits a refusal out. */
  async ask(
    fetcher: Fetcher,
    secrets: SecretValues,
    { path, label, patient }: { readonly path: string; readonly label: string; readonly patient: boolean },
  ): Promise<unknown> {
    const send = (bearer: string) =>
      this.waitingOutOneRefusal(
        () =>
          ask(fetcher, `${API}${path}`, {
            label,
            read: "json",
            headers: { Authorization: `Bearer ${bearer}`, Accept: "application/vnd.api+json" },
            refuses: [429],
          }),
        patient,
      );
    const current = await this.token(fetcher, secrets, { fetchNew: false, patient });
    try {
      return await send(current.value);
    } catch (error) {
      // A token held from earlier can be revoked before its end; one fetched just now being refused is the key.
      if (current.fetchedNow || !(error instanceof AnsweredError) || error.status !== 401) throw error;
      return send((await this.token(fetcher, secrets, { fetchNew: true, patient })).value);
    }
  }

  private async token(
    fetcher: Fetcher,
    secrets: SecretValues,
    options: { readonly fetchNew: boolean; readonly patient: boolean },
  ): Promise<{ value: string; fetchedNow: boolean }> {
    const clientId = secrets.TIDAL_CLIENT_ID ?? "";
    if (!options.fetchNew) {
      if (this.held !== null && this.held.clientId === clientId && this.held.expiresAt > this.deps.now())
        return { value: this.held.value, fetchedNow: false };
      const mirrored = await this.readMirror(clientId);
      if (mirrored !== null) {
        this.held = mirrored;
        return { value: this.held.value, fetchedNow: false };
      }
    }
    const credentials = btoa(`${clientId}:${secrets.TIDAL_CLIENT_SECRET ?? ""}`);
    const answered = await this.waitingOutOneRefusal(
      () =>
        ask(fetcher, TOKEN_URL, {
          label: "TIDAL token",
          read: "json",
          headers: { Authorization: `Basic ${credentials}` },
          form: { grant_type: "client_credentials" },
          refuses: [429],
        }),
      options.patient,
    );
    const value = field(answered, "access_token");
    const expiresIn = field(answered, "expires_in");
    if (typeof value !== "string" || typeof expiresIn !== "number")
      throw new TypeError("TIDAL token answer has no token");
    this.held = { clientId, value, expiresAt: this.deps.now() + expiresIn * 1000 - TOKEN_MARGIN_MS };
    await this.writeMirror(this.held);
    return { value: this.held.value, fetchedNow: true };
  }

  /**
   * Every TIDAL call on this client ID shares one limit (#88): a burst of about 7, then about 2 a
   * second, and a 429 with `Retry-After: 4` past that. A refused call is sent once more after the
   * wait, unless the caller isn't `patient`; refused again, it throws ThrottledError, which finds
   * nothing without failing the look.
   */
  private async waitingOutOneRefusal<T>(send: () => Promise<Answer<T>>, patient: boolean): Promise<T> {
    for (let tries = 1; ; tries++) {
      const answer = await send();
      if (answer.kind === "answered") return answer.body;
      if (answer.kind !== "refused") throw answer.error;
      if (!patient || tries === 2 || answer.retryAfterSeconds > MAX_WAIT_SECONDS)
        throw new ThrottledError("TIDAL", answer.status, answer.retryAfterSeconds);
      await this.sleep(answer.retryAfterSeconds * 1000);
    }
  }

  private sleep(ms: number): Promise<void> {
    return this.deps.sleep === undefined ? scheduler.wait(ms) : this.deps.sleep(ms);
  }

  // The mirror is an optimisation: without it, each fresh isolate fetches a token of its own.
  private async readMirror(clientId: string): Promise<Token | null> {
    try {
      const cached = await this.deps.sharedCache()?.match(mirrorKey(clientId));
      if (cached === undefined) return null;
      const { value, expiresAt } = await cached.json<Partial<Token>>();
      return typeof value === "string" && typeof expiresAt === "number" && expiresAt > this.deps.now()
        ? { clientId, value, expiresAt }
        : null;
    } catch {
      return null;
    }
  }

  private async writeMirror(fresh: Token): Promise<void> {
    const maxAge = Math.floor((fresh.expiresAt - this.deps.now()) / 1000);
    try {
      const body = JSON.stringify({ value: fresh.value, expiresAt: fresh.expiresAt });
      await this.deps
        .sharedCache()
        ?.put(mirrorKey(fresh.clientId), new Response(body, { headers: { "Cache-Control": `max-age=${maxAge}` } }));
    } catch {
      // See readMirror.
    }
  }
}
