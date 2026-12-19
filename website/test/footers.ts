const footer = (share: string, privacy: string) =>
  [
    ["", "/"],
    [share, "/"],
    [privacy, "/privacy"],
  ] as const;

export const FOOTERS = {
  de: footer("Bop teilen", "Datenschutzerklärung und Nutzungsbedingungen"),
  en: footer("Share a bop", "Privacy policy and terms"),
};
