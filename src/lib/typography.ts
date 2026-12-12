/**
 * Bilingual typography utilities (Bangla + English).
 *
 * Font selection itself happens natively per-glyph in CSS via `@font-face`
 * `unicode-range` (Bengali script → Li_Alinur_Nakkhatra_Unicode for headings,
 * Li-Purno-Pran-Unicode for body/UI; Latin/English → existing English fonts
 * unchanged).
 *
 * These helpers detect Bangla script at runtime solely so we can attach
 * `lang="bn"` where needed to neutralize wide English uppercase tracking
 * (which otherwise breaks Bangla matra/conjuncts) without ever touching pure
 * English strings.
 */

/** Matches Bengali Unicode block (U+0980–U+09FF) and Bengali Danda (।, ॥). */
const BANGLA_SCRIPT_RE = /[\u0964\u0965\u0980-\u09FF]/;

/** Returns true if the text contains any Bangla script character. */
export function hasBangla(text?: string | null): boolean {
  return Boolean(text && BANGLA_SCRIPT_RE.test(text));
}

/**
 * Returns `'bn'` when the string contains Bangla characters, or `undefined`
 * for pure English/numeric strings so English typography remains untouched.
 */
export function bnLangAttr(text?: string | null): 'bn' | undefined {
  return hasBangla(text) ? 'bn' : undefined;
}
