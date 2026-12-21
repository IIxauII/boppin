/** The reader's texts, which the server puts in the `<body>`'s data attributes. */
export function pageSays(name: string): string {
  return document.body.getAttribute(`data-${name}`) ?? "";
}
