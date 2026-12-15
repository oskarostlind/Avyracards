-- Språk på kontot och ordern, så att mejl och push som skickas utan
-- request-kontext (Stripe-webhookar, admin, push) går på rätt språk.
--
-- Helt additiv och idempotent: två nullbara kolumner, ingen backfill
-- (null = svenska). MÅSTE köras med `prisma migrate deploy` mot prod FÖRE
-- merge till main — Prisma-klienten läser kolumnerna i varje User-/Order-fråga.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "locale" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "locale" TEXT;
