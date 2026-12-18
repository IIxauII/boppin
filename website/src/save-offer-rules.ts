// The question a bop page asks, pinned by `@boppin/catalog/cases/next-time.json`. Whether the page holds it at all
// is the Saved music app's cookie's (saved-music-app.ts); this keeps it while the page shows.

export interface SaveOffer {
  /** The music app the question offers to save while it shows, or null. */
  readonly offers: string | null;
  /** Once asked, the question never comes back to this page. */
  readonly asked: boolean;
}

export interface SaveOfferRules {
  readonly start: () => SaveOffer;
  /** A music app opened from the page. `writesAsked`: the page now keeps in the cookie that it asked. */
  readonly opened: (offer: SaveOffer, musicApp: string) => { offer: SaveOffer; writesAsked: boolean };
  readonly notNow: (offer: SaveOffer) => SaveOffer;
}

/**
 * The bop page's script inlines this function's source, so the page runs what the tests check. It reads
 * nothing outside its arguments, and holds no named function: the Worker's bundler (keepNames) puts a call
 * to its own helper after each one, which the page doesn't have.
 */
export function saveOfferRules(): SaveOfferRules {
  return {
    start() {
      return { offers: null, asked: false };
    },
    // While it shows, another music app opened moves it there: it is still the one question.
    opened(offer, musicApp) {
      if (offer.asked && offer.offers === null) return { offer, writesAsked: false };
      return { offer: { offers: musicApp, asked: true }, writesAsked: !offer.asked };
    },
    notNow(offer) {
      return { offers: null, asked: offer.asked };
    },
  };
}

export const SAVE_OFFER_RULES = saveOfferRules();

/** For a page script: a `var` holding the rules, run from the same source. */
export function saveOfferRulesScript(name: string): string {
  return `var ${name} = (${saveOfferRules.toString()})();`;
}
