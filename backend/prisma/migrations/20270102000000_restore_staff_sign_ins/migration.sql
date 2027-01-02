-- Only successful staff sign-ins have a reliable historical timestamp.
-- Never infer a sign-in from account creation, edits, or general activity.
UPDATE "User" AS u
SET "lastLoginAt" = history."lastSignIn"
FROM (
  SELECT "actorId", MAX("createdAt") AS "lastSignIn"
  FROM "AdminAuditLog"
  WHERE "action" = 'STAFF_SIGNED_IN'
    AND "outcome" = 'SUCCEEDED'
    AND "targetType" = 'User'
    AND "targetId" = "actorId"
  GROUP BY "actorId"
) AS history
WHERE u.id = history."actorId"
  AND u."lastLoginAt" IS NULL
  AND u."deletedAt" IS NULL;
