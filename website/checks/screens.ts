export type Viewport = { readonly width: number; readonly height: number };

export const PHONE: Viewport = { width: 390, height: 844 };
export const DESKTOP: Viewport = { width: 1280, height: 800 };
export const PHONE_AND_DESKTOP = [PHONE, DESKTOP];

/** The page's own fill and ink in each colour scheme, as `getComputedStyle` gives them. */
export const PAGE_COLOURS = {
  light: { background: "rgb(255, 255, 255)", ink: "rgb(0, 0, 0)" },
  dark: { background: "rgb(0, 0, 0)", ink: "rgb(255, 255, 255)" },
} as const;

/** A screen the landing page picks its layout for: the wide page needs a mouse (no touch) from 880 px wide. */
export type Screen = { readonly name: string; readonly viewport: Viewport; readonly touch: boolean };
export const PHONE_WITH_TOUCH: Screen = { name: "a phone", viewport: PHONE, touch: true };
export const WIDE_TOUCH_SCREEN: Screen = { name: "a wide touch screen", viewport: DESKTOP, touch: true };
export const DESKTOP_WITH_A_MOUSE: Screen = { name: "a desktop with a mouse", viewport: DESKTOP, touch: false };
export const NARROW_DESKTOP_WINDOW: Screen = {
  name: "a desktop window under 880 px",
  viewport: { width: 800, height: 700 },
  touch: false,
};
/** Every screen but the desktop with a mouse gets the phone's pick. */
export const PHONES_PICK_SCREENS = [PHONE_WITH_TOUCH, WIDE_TOUCH_SCREEN, NARROW_DESKTOP_WINDOW];
export const SCREENS = [...PHONES_PICK_SCREENS, DESKTOP_WITH_A_MOUSE];
