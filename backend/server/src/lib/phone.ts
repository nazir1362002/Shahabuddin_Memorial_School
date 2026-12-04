/**
 * Bangladesh mobile numbers (plan 7.3): eleven digits, "01" then 3 to 9, then eight digits.
 * Visitors type them many ways, so everything is normalised to the plain local form first:
 *   "+880 1712-345678", "8801712345678", "01712 345 678", "০১৭১২৩৪৫৬৭৮"  ->  "01712345678"
 */
const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';
export const BD_MOBILE = /^01[3-9]\d{8}$/;

export function normalizePhone(input: string): string {
  let s = input
    .replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)))
    .replace(/[\s\-().]/g, '');
  if (s.startsWith('+880')) s = `0${s.slice(4)}`;
  else if (s.startsWith('880') && s.length === 13) s = `0${s.slice(3)}`;
  return s;
}

export const isBdMobile = (normalized: string): boolean => BD_MOBILE.test(normalized);
