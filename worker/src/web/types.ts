import type { PageOptions, Reader, WithoutPage } from "@boppin/website";
import type { BopStore } from "../bops/bop-store";
import type { Looks } from "../looks/looks";
import type { SourceMusicApp } from "../music-apps/source-music-apps";
import type { SongSuggest } from "../suggestions/song-search";

declare module "hono" {
  interface ContextRenderer {
    (answer: PageOptions | WithoutPage): Response;
  }
}

interface Parts {
  readonly looks: Looks;
  readonly store: Pick<BopStore, "open" | "connect">;
  readonly sourceMusicApps: readonly SourceMusicApp[];
}

export interface RouterOptions {
  readonly looksFor: (env: Env) => Parts;
  /** `visitor` is an IP address, or null for a request Cloudflare didn't serve. */
  readonly suggestFor: (env: Env, visitor: string | null) => SongSuggest;
  readonly pasteAllowed: (env: Env, visitor: string | null) => Promise<boolean>;
  readonly endedVersions?: ReadonlySet<string> | undefined;
}

export interface Web {
  readonly Bindings: Env;
  readonly Variables: { readonly url: URL; readonly reader: Reader };
}

export interface Api {
  readonly Bindings: Env;
  readonly Variables: Web["Variables"] & { readonly parts: Parts };
}
