/**
 * The list search boxes' matching (fleet, rentals): every word typed must
 * appear in one of a record's texts. Case, spaces and punctuation are
 * ignored, so "cbv0294" finds "NW CBV-0294" and "0764" finds "+41 764…".
 */

/** Lower case, letters and digits only. */
export const compact = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** Whether every word of `query` appears in one of `texts`. An empty query matches everything. */
export function matchesWords(texts: Array<string | null | undefined>, query: string): boolean {
  const words = query.trim().split(/\s+/).map(compact).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = texts.filter((text): text is string => Boolean(text)).map(compact);
  return words.every((word) => haystack.some((text) => text.includes(word)));
}
