import { startCopyAndShare } from "./copy-and-share";
import { startLiveLinks } from "./live-links";
import { startRecord } from "./record";
import { startSaveOffer } from "./save-offer";
import { startSleeveCover } from "./sleeve-cover";

startRecord();
startCopyAndShare();
startSleeveCover();

// The Maker's arrival address counts only for this visit: a reload has to show a Receiver's page.
const { address } = document.body.dataset;
if (address !== undefined && address !== "") history.replaceState(history.state, "", address + location.hash);
startLiveLinks();
startSaveOffer();
