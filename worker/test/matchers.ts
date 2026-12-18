import { expect } from "vitest";

// Vitest types these matchers as `any`, which would spread into the value a test expects. `unknown` fits there too.

export const textWith = (part: string): unknown => expect.stringContaining(part);

export const textLike = (pattern: RegExp): unknown => expect.stringMatching(pattern);

export const listWith = (...items: readonly unknown[]): unknown => expect.arrayContaining([...items]);

export const anyList = (): unknown => expect.any(Array);
