![AvyraCards](docs/readme/banner.webp)

# AvyraCards

A digital business card on a physical NFC card. Tap the card on a phone and your profile opens in the browser. The person you meet does not need an app.

[avyracards.se](https://avyracards.se) · [App Store](https://apps.apple.com/se/app/id6760271330)

I'm a co-founder. The first version was written in Python and Flask, and this is the rewrite.

## What it does

- **Two profiles on one card.** Switch between a social and a business profile, each with its own photo, links and design.
- **Theme editor** with templates, fonts, backgrounds and button styles.
- **Save contact** as a vCard, straight to the phone.
- **Apple Wallet and Google Wallet** passes with a QR code.
- **Statistics** on views, clicks and saved contacts, without tracking cookies.
- **Shop** for ordering cards, and an admin panel for handling them.

## Worth a look in the code

- **Claiming a card.** The code printed on a card is public, so it cannot prove ownership. A separate secret token does, and the claim is a conditional update, so two people cannot claim the same card. [`src/lib/card-claim.ts`](src/lib/card-claim.ts)
- **Counting visitors without storing them.** A salted hash that changes every day gives unique visitors per day. No IP address or user agent is saved. [`src/lib/analytics/visitor-hash.ts`](src/lib/analytics/visitor-hash.ts)
- **One source for wallet passes.** Apple and Google passes are built from the same rules as the public profile, so they always show the same thing. [`src/lib/wallet/pass-content.ts`](src/lib/wallet/pass-content.ts)

## Stack

| | |
|---|---|
| App | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS |
| Native | Capacitor for iOS |
| Data | PostgreSQL, Prisma, Vercel Blob |
| Auth | NextAuth v5, with email and Sign in with Apple |
| Payments | Stripe, Apple in-app purchases |
| Other | Firebase push, Resend, MaxMind |
| Tests | Vitest |

## Run it locally

You need Node.js and a PostgreSQL database.

```bash
npm install
npx prisma db push
npm run dev
```

Set at least `DATABASE_URL` and `NEXTAUTH_SECRET` in `.env`. Stripe, wallet passes, push and email each need their own keys. [`src/lib/config/health.ts`](src/lib/config/health.ts) lists them.

```bash
npm test
```

## Where things are

```
src/app/         pages and API routes
src/components/  UI, including the theme editor
src/lib/         card claiming, analytics, wallet, billing
src/data/        theme templates
prisma/          database schema
ios/             Capacitor project
```
