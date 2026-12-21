/** A copy of what an empty `<template>` of the page holds, to be filled. */
export function fromTemplate(id: string): HTMLElement | null {
  const template = document.querySelector<HTMLTemplateElement>(`template#${id}`);
  return template && document.importNode(template.content, true).querySelector<HTMLElement>("*");
}
