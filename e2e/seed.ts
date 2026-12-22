/**
 * Idempotent seed för E2E-sviten. Körs från global-setup.ts efter att schemat
 * synkats. Varje körning återställer testkontona till exakt samma utgångsläge
 * (länkar, teman, profilläge, onboarding, kort) — så att sviten kan köras om
 * och om igen mot samma lokala databas.
 *
 * Rör bara rader som hör till E2E (e-post på @e2e.test, kortkoder E2E*,
 * produkter med kända slugs). Körs ALDRIG mot annat än lokal databas — se
 * assertLocalDatabase i global-setup.ts.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  ADMIN_USER,
  CLAIMED_CARD,
  E2E_FLOW_EMAIL_DOMAIN,
  E2E_PASSWORD,
  PUBLIC_USER,
  VARIANTS,
  allSeedUsers,
  unclaimedCardFor,
} from "./data";

const E2E_ORDER_ID = "e2e-order-cards";

export async function seed() {
  const prisma = new PrismaClient();
  try {
    // Låg kostnadsfaktor: seeden körs vid varje testkörning.
    const passwordHash = await bcrypt.hash(E2E_PASSWORD, 8);

    // Företagskonton: organisationer och hanterade profiler som
    // organizations.spec skapat. Medlemmarnas organizationId nollas av FK:n.
    await prisma.organization.deleteMany({ where: { slug: { startsWith: "e2e-org-" } } });
    await prisma.user.deleteMany({ where: { isManaged: true, username: { startsWith: "e2e_managed_" } } });
    // org-onboarding.spec: konton som registrerats/tagit över profiler i flödet.
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${E2E_FLOW_EMAIL_DOMAIN}` } } });

    for (const u of allSeedUsers()) {
      const data = {
        email: u.email,
        username: u.username,
        name: u.name,
        bio: u.bio ?? null,
        passwordHash,
        emailVerified: new Date("2026-01-01T00:00:00Z"),
        isPremium: u.isPremium ?? false,
        role: u.role ?? "USER",
        hasSeenOnboarding: u.hasSeenOnboarding ?? true,
        profileMode: u.profileMode ?? "SOCIAL",
        avatarUrl: u.avatarUrl ?? null,
        phoneNumber: u.phoneNumber ?? null,
        contactEmail: u.contactEmail ?? null,
        // Redirect nollställs så att varje körning börjar likadant (teman nedan).
        redirectEnabled: false,
        redirectLinkId: null,
        isSuspended: false,
        organizationId: null,
        isManaged: false,
        premiumSource: null,
        companyName: null,
        // apple-username.spec gör om sitt konto till ett Apple-konto.
        appleId: null,
        appleEmail: null,
      };
      const user = await prisma.user.upsert({
        where: { email: u.email },
        create: data,
        update: data,
      });
      // Prisma: null för Json-fält kräver DbNull — enklast via rå SQL.
      await prisma.$executeRaw`UPDATE "User" SET "themeSettings" = NULL, "businessThemeSettings" = NULL WHERE id = ${user.id}`;

      await prisma.link.deleteMany({ where: { userId: user.id } });
      if (u.links?.length) {
        await prisma.link.createMany({
          data: u.links.map((l, i) => ({
            userId: user.id,
            title: l.title,
            url: l.url,
            mode: l.mode,
            isActive: l.isActive ?? true,
            order: i,
          })),
        });
      }
      // Blockeringar/rapporter från tidigare körningar ska inte påverka.
      await prisma.userBlock.deleteMany({ where: { OR: [{ blockerId: user.id }, { blockedId: user.id }] } });
    }

    // Produkter så att /order och /get-started renderar som i produktion.
    await seedProducts(prisma);

    // Kort: en order som alla E2E-kort hänger på.
    const publicUser = await prisma.user.findUniqueOrThrow({ where: { email: PUBLIC_USER.email } });
    await prisma.order.upsert({
      where: { id: E2E_ORDER_ID },
      create: { id: E2E_ORDER_ID, amountTotal: 0, customerEmail: ADMIN_USER.email, status: "SHIPPED" },
      update: {},
    });

    const cards = [
      { ...CLAIMED_CARD, status: "CLAIMED" as const, assignedUserId: publicUser.id, claimedAt: new Date() },
      ...VARIANTS.map((v) => ({
        ...unclaimedCardFor(v),
        status: "UNCLAIMED" as const,
        assignedUserId: null,
        claimedAt: null,
      })),
    ];
    for (const c of cards) {
      await prisma.card.upsert({
        where: { cardCode: c.cardCode },
        create: { ...c, orderId: E2E_ORDER_ID },
        update: { ...c, orderId: E2E_ORDER_ID },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function seedProducts(prisma: PrismaClient) {
  const products = [
    { slug: "standard-card", name: "Standardkort", variants: [{ name: "Classic Black", type: "PHYSICAL", price: 19900, colorCode: "#000000" }] },
    { slug: "metal-card", name: "Metallkort", variants: [{ name: "Matte Black", type: "PHYSICAL", price: 69900, colorCode: "#111111" }] },
    { slug: "premium-bundle", name: "Premium Bundle", variants: [{ name: "6 Månader", type: "DIGITAL", price: 29900, compareAtPrice: 47400 }] },
    { slug: "premium-subscription", name: "Premium", variants: [{ name: "Månad", type: "SUBSCRIPTION", price: 6900 }] },
  ];
  for (const p of products) {
    const product = await prisma.product.upsert({
      where: { slug: p.slug },
      create: { slug: p.slug, name: p.name, isActive: true },
      update: { isActive: true },
    });
    const existing = await prisma.productVariant.count({ where: { productId: product.id } });
    if (existing === 0) {
      await prisma.productVariant.createMany({
        data: p.variants.map((v) => ({ ...v, productId: product.id, stock: 9999, isActive: true })),
      });
    }
  }
}
