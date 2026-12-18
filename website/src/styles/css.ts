// How a value of look.ts reads in CSS: a length, a time, a share.
export const px = (value: number | string): string => (typeof value === "number" ? `${value}px` : value);
export const s = (ms: number): string => `${ms / 1000}s`;
export const pc = (share: number): string => `${Math.round(share * 10000) / 100}%`;
