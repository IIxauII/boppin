/** By the pointer, not by width alone: a touch screen of any width gets the phone's pick (#293). */
export const WIDE_PAGE = "(min-width:880px) and (hover:hover) and (pointer:fine)";
export const PHONES_PICK = `not all and ${WIDE_PAGE}`;
