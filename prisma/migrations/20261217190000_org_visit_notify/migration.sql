-- Mottagare av besöksnotiser för orgens hanterade profiler.
ALTER TABLE "Organization" ADD COLUMN "visitNotifyUserIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Befintliga orgar: ägarna (OWNER) får notiserna från start.
UPDATE "Organization" o
SET "visitNotifyUserIds" = sub.ids
FROM (
  SELECT "organizationId", array_agg("userId") AS ids
  FROM "OrganizationRole"
  WHERE "role" = 'OWNER'
  GROUP BY "organizationId"
) sub
WHERE sub."organizationId" = o."id";
