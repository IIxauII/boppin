export interface SaveOffer {
  readonly offers: string | null;
  readonly asked: boolean;
}

interface SaveOfferRules {
  readonly start: () => SaveOffer;
  readonly opened: (offer: SaveOffer, musicApp: string) => { offer: SaveOffer; writesAsked: boolean };
  readonly notNow: (offer: SaveOffer) => SaveOffer;
}

export const SAVE_OFFER_RULES: SaveOfferRules = {
  start() {
    return { offers: null, asked: false };
  },
  opened(offer, musicApp) {
    if (offer.asked) return { offer, writesAsked: false };
    return { offer: { offers: musicApp, asked: true }, writesAsked: true };
  },
  notNow(offer) {
    return { offers: null, asked: offer.asked };
  },
};
