const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export const SHARE_ID_LENGTH = 8;
export const SHARE_ID_PATTERN = /^[0-9A-Za-z]{8}$/u;

export function newShareId(): string {
  let id = "";
  while (id.length < SHARE_ID_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(SHARE_ID_LENGTH * 2));
    for (const byte of bytes) {
      // 248 = 62 * 4: drop the top values so every character is equally likely.
      if (byte < 248 && id.length < SHARE_ID_LENGTH) id += ALPHABET[byte % 62];
    }
  }
  return id;
}
