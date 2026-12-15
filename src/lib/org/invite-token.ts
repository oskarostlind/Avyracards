import { createHash, randomBytes } from "node:crypto";

/**
 * Inbjudningstoken till en organisation. Själva token finns bara i mejlets
 * länk (/join?token=…); databasen sparar sha256-hashen, så en läckt databas
 * räcker inte för att gå med i någon org.
 *
 * Ren modul (ingen Prisma) — testas i __tests__/invite-token.test.ts.
 */

export const INVITE_TOKEN_BYTES = 32;
export const INVITE_TTL_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Max antal adresser per inbjudningsomgång (skydd mot massutskick). */
export const MAX_INVITES_PER_BATCH = 50;

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Ny token (base64url, 43 tecken) + hashen som sparas. */
export function generateInviteToken(): { token: string; tokenHash: string } {
  const token = randomBytes(INVITE_TOKEN_BYTES).toString("base64url");
  return { token, tokenHash: hashInviteToken(token) };
}

/** Rimlighetskontroll innan vi ens slår i databasen. */
export function looksLikeInviteToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(value);
}

export function inviteExpiresAt(now: Date = new Date()): Date {
  return new Date(now.getTime() + INVITE_TTL_DAYS * DAY_MS);
}

export type InviteState = "valid" | "expired" | "accepted";

export function inviteState(
  invite: { expiresAt: Date; acceptedAt: Date | null },
  now: Date = new Date(),
): InviteState {
  if (invite.acceptedAt) return "accepted";
  if (invite.expiresAt.getTime() <= now.getTime()) return "expired";
  return "valid";
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeInviteEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isInviteEmail(value: string): boolean {
  return value.length <= 254 && EMAIL_PATTERN.test(value);
}

/**
 * Tolkar en lista med mejladresser (en per rad; komma, semikolon och mellanslag
 * går också). Returnerar unika giltiga adresser (gemener, i ordning) och de
 * rader som inte var adresser.
 */
export function parseInviteEmails(input: string): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const part of input.split(/[\s,;]+/)) {
    // "Namn <a@b.se>" → a@b.se
    const cleaned = normalizeInviteEmail(part.replace(/^<|>$/g, ""));
    if (!cleaned) continue;
    if (!isInviteEmail(cleaned)) {
      invalid.push(part.trim());
      continue;
    }
    if (seen.has(cleaned)) continue;
    seen.add(cleaned);
    valid.push(cleaned);
  }
  return { valid, invalid };
}
