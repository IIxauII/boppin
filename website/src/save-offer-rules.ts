export interface SaveOffer {
  readonly offers: string | null;
  readonly asked: boolean;
}

export interface SaveOfferRules {
  readonly start: () => SaveOffer;
  readonly opened: (offer: SaveOffer, musicApp: string) => { offer: SaveOffer; writesAsked: boolean };
  readonly notNow: (offer: SaveOffer) => SaveOffer;
}

/** Inlined into a page script: it holds no named function and reads only its arguments (src/inlined-rules.ts). */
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
