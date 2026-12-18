import { BASE_STYLES } from "./styles/base";
import { BOP_PAGE_STYLES } from "./styles/bop-page";
import { DOC_STYLES } from "./styles/doc";
import { FIRST_SCREEN_STYLES } from "./styles/first-screen";
import { MESSAGE_STYLES } from "./styles/message";
import { PASTE_BOX_STYLES } from "./styles/paste-box";
import { RECORD_STYLES } from "./styles/record";
import { SETTINGS_STYLES } from "./styles/settings";

// The look is flat black and white (the system setting picks which way round), hairline borders, no
// shadows and the device's own font; the only colour is album covers and the music apps' own marks.
// A page is one request and loads no font.

// Every colour, measure, time and curve the look file holds comes from look.ts, which libs/look writes.
// The parts are in styles/, in the order the page has them: where two rules weigh the same, the later one wins.
export const STYLES = `
${BASE_STYLES}

${RECORD_STYLES}

${FIRST_SCREEN_STYLES}

${PASTE_BOX_STYLES}

${BOP_PAGE_STYLES}

${MESSAGE_STYLES}

${SETTINGS_STYLES}

${DOC_STYLES}

/* A refusal's note still fades in: a fade moves nothing. */
@media (prefers-reduced-motion:reduce){*:not(.error),*::before,*::after{animation:none!important}*,*::before,*::after{transition:none!important}}
`;
