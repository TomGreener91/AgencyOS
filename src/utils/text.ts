/**
 * Normalises text for forgiving search: strips diacritics, lowercases and collapses whitespace.
 */
export const normaliseSearchText = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
