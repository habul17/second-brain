/**
 * What the database can't keep as it is. A zero character (it comes with some pasted text and old Windows files) would block the whole save.
 * Half an emoji (text cut in the middle of one) would come back as "�", as if the page had changed somewhere else.
 */
export const noZeros = (text: string) => text.replaceAll("\u0000", "").replace(/\p{Cs}/gu, "\uFFFD")
