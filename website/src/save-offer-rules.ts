export interface SaveOffer {
  readonly offers: string | null;
  readonly asked: boolean;
}

export interface SaveOfferRules {
  readonly start: () => SaveOffer;
  readonly opened: (offer: SaveOffer, musicApp: string) => { offer: SaveOffer; writesAsked: boolean };
  readonly notNow: (offer: SaveOffer) => SaveOffer;
}

/**
 * The page inlines this function's source, so it reads nothing outside its arguments and holds no named function: the
 * Worker's bundler (keepNames) puts a call to its own helper after each one, which the page doesn't have.
 */
export function saveOfferRules(): SaveOfferRules {
  return {
    start() {
      return { offers: null, asked: false };
    },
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

export function saveOfferRulesScript(name: string): string {
  return `var ${name} = (${saveOfferRules.toString()})();`;
}
