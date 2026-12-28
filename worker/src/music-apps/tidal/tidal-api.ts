import { AnsweredError, ThrottledError } from "../../http/errors";
import { ask, type Answer } from "../../http/http";
import { field } from "../../lib/json";
import type { SecretValues } from "../../lib/secrets";
import type { Fetcher, SharedCache } from "../../lib/types";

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
  /** A changed secret mustn't keep the old client's token. */
  readonly clientId: string;
  readonly value: string;
  readonly expiresAt: number;
}

interface TokenRequest {
  readonly fetcher: Fetcher;
  readonly secrets: SecretValues;
  readonly clientId: string;
  readonly patient: boolean;
}

const mirrorKey = (clientId: string): string => `https://tidal.boppin.invalid/token/${encodeURIComponent(clientId)}`;

export class TidalApi {
  private held: Token | null = null;
  private readonly inflight = new Map<string, Promise<Token>>();

  constructor(private readonly deps: TidalAccessDeps) {}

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
            redirect: "manual",
          }),
        patient,
      );
    const request: TokenRequest = { fetcher, secrets, clientId: secrets.TIDAL_CLIENT_ID ?? "", patient };
    const current = await this.token(request);
    try {
      return await send(current.value);
    } catch (error) {
      // A held token can be revoked before its end, but a fresh one refused means the key is wrong.
      if (current.fetchedNow || !(error instanceof AnsweredError) || error.status !== 401) throw error;
      const fresh = await this.rotateToken(request, current.value);
      return send(fresh.value);
    }
  }

  private heldFor(clientId: string): Token | null {
    return this.held !== null && this.held.clientId === clientId && this.held.expiresAt > this.deps.now()
      ? this.held
      : null;
  }

  private async token(request: TokenRequest): Promise<{ readonly value: string; readonly fetchedNow: boolean }> {
    const held = this.heldFor(request.clientId);
    if (held !== null) return { value: held.value, fetchedNow: false };
    const pending = this.inflight.get(request.clientId);
    if (pending !== undefined) return { value: (await pending).value, fetchedNow: true };
    const mirrored = await this.readMirror(request.clientId);
    const afterMirror = this.inflight.get(request.clientId);
    if (afterMirror !== undefined) return { value: (await afterMirror).value, fetchedNow: true };
    const latest = this.heldFor(request.clientId);
    if (latest !== null) return { value: latest.value, fetchedNow: false };
    if (mirrored !== null) {
      this.held = mirrored;
      return { value: mirrored.value, fetchedNow: false };
    }
    const fresh = await this.fetchToken(request);
    return { value: fresh.value, fetchedNow: true };
  }

  private rotateToken(request: TokenRequest, rejected: string): Promise<Token> {
    const held = this.heldFor(request.clientId);
    if (held !== null && held.value !== rejected) return Promise.resolve(held);
    if (this.held !== null && this.held.clientId === request.clientId) this.held = null;
    return this.fetchToken(request);
  }

  private fetchToken(request: TokenRequest): Promise<Token> {
    const pending = this.inflight.get(request.clientId);
    if (pending !== undefined) return pending;
    const task = this.loadAndClear(request);
    this.inflight.set(request.clientId, task);
    return task;
  }

  private async loadAndClear(request: TokenRequest): Promise<Token> {
    try {
      return await this.requestToken(request);
    } finally {
      this.inflight.delete(request.clientId);
    }
  }

  private async requestToken({ fetcher, secrets, clientId, patient }: TokenRequest): Promise<Token> {
    const credentials = btoa(`${clientId}:${secrets.TIDAL_CLIENT_SECRET ?? ""}`);
    const answered = await this.waitingOutOneRefusal(
      () =>
        ask(fetcher, TOKEN_URL, {
          label: "TIDAL token",
          read: "json",
          headers: { Authorization: `Basic ${credentials}` },
          form: { grant_type: "client_credentials" },
          refuses: [429],
          redirect: "manual",
        }),
      patient,
    );
    const value = field(answered, "access_token");
    const expiresIn = field(answered, "expires_in");
    if (
      typeof value !== "string" ||
      value.length === 0 ||
      typeof expiresIn !== "number" ||
      !Number.isFinite(expiresIn) ||
      expiresIn <= 0
    )
      throw new TypeError("TIDAL token answer has no token");
    const fresh: Token = { clientId, value, expiresAt: this.deps.now() + expiresIn * 1000 - TOKEN_MARGIN_MS };
    this.held = fresh;
    await this.writeMirror(fresh);
    return fresh;
  }

  /**
   * Every TIDAL call on this client ID shares one limit: a burst of about 7, then about 2 a second, and a 429 with
   * `Retry-After: 4` past that.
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

  private async readMirror(clientId: string): Promise<Token | null> {
    try {
      const cached = await this.deps.sharedCache()?.match(mirrorKey(clientId));
      if (cached === undefined) return null;
      const { value, expiresAt } = await cached.json<Partial<Token>>();
      return typeof value === "string" &&
        value.length > 0 &&
        typeof expiresAt === "number" &&
        Number.isFinite(expiresAt) &&
        expiresAt > this.deps.now()
        ? { clientId, value, expiresAt }
        : null;
    } catch {
      return null;
    }
  }

  private async writeMirror(fresh: Token): Promise<void> {
    const maxAge = Math.floor((fresh.expiresAt - this.deps.now()) / 1000);
    if (maxAge <= 0) return;
    try {
      const body = JSON.stringify({ value: fresh.value, expiresAt: fresh.expiresAt });
      await this.deps
        .sharedCache()
        ?.put(mirrorKey(fresh.clientId), new Response(body, { headers: { "Cache-Control": `max-age=${maxAge}` } }));
    } catch {
      // Without the mirror, each fresh isolate fetches a token of its own.
    }
  }
}
