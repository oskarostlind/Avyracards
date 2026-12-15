/**
 * Låsbara fält för företagskonton.
 *
 * En organisation kan låsa delar av medlemmarnas BUSINESS-profil (bolagsnamn,
 * logga, tema …) så att varumärket hålls enhetligt. Låsningen gäller bara när
 * medlemmen själv redigerar — org-admin och plattformsadmin får alltid ändra.
 *
 * Ren modul (ingen Prisma), så att reglerna kan enhetstestas.
 */

export const ORG_LOCKABLE_FIELDS = [
  "theme", // businessThemeSettings
  "companyName",
  "companyLogoUrl",
  "companyDescription",
  "companyWebsite",
  "careerPageUrl",
] as const;

export type OrgLockableField = (typeof ORG_LOCKABLE_FIELDS)[number];

/** Vilken kolumn på User som ett låsbart fält motsvarar. */
export const LOCKABLE_FIELD_COLUMN: Record<OrgLockableField, string> = {
  theme: "businessThemeSettings",
  companyName: "companyName",
  companyLogoUrl: "companyLogoUrl",
  companyDescription: "companyDescription",
  companyWebsite: "companyWebsite",
  careerPageUrl: "careerPageUrl",
};

export function isOrgLockableField(value: unknown): value is OrgLockableField {
  return typeof value === "string" && (ORG_LOCKABLE_FIELDS as readonly string[]).includes(value);
}

/** Tvättar en godtycklig lista till giltiga, unika låsnycklar (i kanonisk ordning). */
export function normalizeLockedFields(input: unknown): OrgLockableField[] {
  if (!Array.isArray(input)) return [];
  const wanted = new Set(input.filter(isOrgLockableField));
  return ORG_LOCKABLE_FIELDS.filter((field) => wanted.has(field));
}

/** User-kolumner som är låsta givet orgens låsnycklar. */
export function lockedColumns(lockedFields: readonly string[]): string[] {
  return normalizeLockedFields(lockedFields).map((field) => LOCKABLE_FIELD_COLUMN[field]);
}

/** Sant om BUSINESS-temat är låst. */
export function isThemeLocked(lockedFields: readonly string[]): boolean {
  return lockedFields.includes("theme");
}

/**
 * Tar bort låsta kolumner ur en uppdatering. Fält som är `undefined` räknas
 * inte som försök (Prisma ignorerar dem ändå). Returnerar de borttagna
 * kolumnnamnen så att API:t kan berätta det för klienten.
 */
export function stripLockedFields<T extends Record<string, unknown>>(
  data: T,
  lockedFields: readonly string[],
): { data: Partial<T>; removed: string[] } {
  const columns = new Set(lockedColumns(lockedFields));
  if (columns.size === 0) return { data: { ...data }, removed: [] };

  const next: Partial<T> = {};
  const removed: string[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (columns.has(key)) {
      if (value !== undefined) removed.push(key);
      continue;
    }
    (next as Record<string, unknown>)[key] = value;
  }
  return { data: next, removed };
}

/** Minsta bild av en org som behövs för att räkna ut medlemmarnas värden. */
export type OrgBrandSource = {
  name: string;
  logoUrl: string | null;
  description: string | null;
  website: string | null;
  brandTheme: unknown;
};

/**
 * Orgens värden översatta till User-kolumner:
 * name→companyName, logoUrl→companyLogoUrl, description→companyDescription,
 * website→companyWebsite, brandTheme→businessThemeSettings.
 * careerPageUrl har inget org-värde (låsning betyder då bara "får ej ändras").
 */
export function orgBrandColumns(org: OrgBrandSource): Record<string, unknown> {
  const values: Record<string, unknown> = {
    companyName: org.name,
    companyLogoUrl: org.logoUrl,
    companyDescription: org.description,
    companyWebsite: org.website,
  };
  if (org.brandTheme !== null && org.brandTheme !== undefined) {
    values.businessThemeSettings = org.brandTheme;
  }
  return values;
}

/**
 * Värden att skriva till en medlem: låsta fält skrivs alltid över med orgens
 * värde; olåsta fylls bara i om medlemmen saknar värde (`current` null/tomt).
 */
export function memberBrandUpdate(
  org: OrgBrandSource & { lockedFields: readonly string[] },
  current: Record<string, unknown>,
): Record<string, unknown> {
  const locked = new Set(lockedColumns(org.lockedFields));
  const update: Record<string, unknown> = {};
  for (const [column, value] of Object.entries(orgBrandColumns(org))) {
    if (value === null || value === undefined) continue;
    const existing = current[column];
    const isEmpty = existing === null || existing === undefined || existing === "";
    if (locked.has(column) || isEmpty) update[column] = value;
  }
  return update;
}

/**
 * Varumärkeslås och brand-tema är premiumfunktioner (beslut 3). För en
 * gratisorg sprids bara bolagsfälten (och bara där medlemmen saknar värde);
 * tema och lås ignoreras.
 */
export function effectiveBrandSource<T extends OrgBrandSource & { lockedFields: readonly string[] }>(
  org: T,
  premium: boolean,
): T {
  if (premium) return org;
  return { ...org, brandTheme: null, lockedFields: [] };
}
