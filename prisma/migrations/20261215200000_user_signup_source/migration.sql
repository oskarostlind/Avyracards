-- Var en ny användare kom ifrån (first touch). Helt additiv: nullbara kolumner,
-- äldre konton får NULL.
ALTER TABLE "User" ADD COLUMN "signupReferrer" TEXT;
ALTER TABLE "User" ADD COLUMN "signupLandingPath" TEXT;
ALTER TABLE "User" ADD COLUMN "signupUtmSource" TEXT;
ALTER TABLE "User" ADD COLUMN "signupUtmMedium" TEXT;
ALTER TABLE "User" ADD COLUMN "signupUtmCampaign" TEXT;
ALTER TABLE "User" ADD COLUMN "signupPlatform" TEXT;
