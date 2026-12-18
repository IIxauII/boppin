import { copyOnClick, shareOnClick } from "./copy-share";
import { listen } from "./live-links";
import { turnRecords } from "./record";
import { offerToSave } from "./save-offer";
import { retrySleeveCover } from "./sleeve-cover";

turnRecords();
copyOnClick();
shareOnClick();
retrySleeveCover();

const passOn = document.querySelector<HTMLElement>(".pass-on");
if (passOn) passOn.hidden = false;

// The Maker's arrival address counts only for this visit: a reload has to show a Receiver's page.
const { address, live, links, autoOpen, openInBefore = "", openInAfter = "" } = document.body.dataset;
if (address) history.replaceState(history.state, "", address + location.hash);
if (live && links)
  listen({
    live,
    links,
    reader: { savedMusicApp: autoOpen || null, maker: address !== undefined },
    openIn: [openInBefore, openInAfter],
  });

const offer = document.querySelector<HTMLElement>(".save-offer");
if (offer) offerToSave(offer);
