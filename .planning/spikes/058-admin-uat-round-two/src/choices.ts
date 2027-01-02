/** Texts as the options of an `Input`, each its own id. */
export const choicesOf = (texts: Array<string>) => texts.map((text) => ({ id: text, label: text }));
