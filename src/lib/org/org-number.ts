/**
 * Svenska organisationsnummer (beslut 7: företag registrerar sig själva med
 * org.nr). 10 siffror, kontrollsiffra enligt Luhn (mod 10), sparas
 * normaliserat som NNNNNN-NNNN.
 *
 * Accepterar vanliga skrivsätt: "5560360793", "556036-0793", "556036 0793"
 * och 12-siffrigt med sekelprefix "16" (aktiebolag skrivs ibland så).
 * Ren modul — testas i __tests__/org-number.test.ts.
 */

/** Luhn-kontroll av en sifferserie (sista siffran är kontrollsiffran). */
export function luhnValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

/** Bara siffrorna (10 st), eller null om formatet inte går att tolka. */
function orgNumberDigits(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^[\d\s-]+$/.test(trimmed)) return null;
  let digits = trimmed.replace(/[\s-]/g, "");
  // 16NNNNNNNNNN — juridiska personers "sekelsiffror".
  if (digits.length === 12 && digits.startsWith("16")) digits = digits.slice(2);
  return digits.length === 10 ? digits : null;
}

/** Sant om värdet är ett giltigt svenskt organisationsnummer. */
export function isValidOrgNumber(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const digits = orgNumberDigits(raw);
  return !!digits && luhnValid(digits);
}

/** NNNNNN-NNNN, eller null om numret är ogiltigt. */
export function normalizeOrgNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = orgNumberDigits(raw);
  if (!digits || !luhnValid(digits)) return null;
  return `${digits.slice(0, 6)}-${digits.slice(6)}`;
}
