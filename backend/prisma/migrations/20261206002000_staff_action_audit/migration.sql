BEGIN;
SET LOCAL lock_timeout = '5s';

-- CreateEnum
CREATE TYPE "AdminAuditOutcome" AS ENUM ('STARTED', 'SUCCEEDED', 'FAILED');

-- AlterTable
ALTER TABLE "AdminAuditLog" ADD COLUMN     "actorName" TEXT,
ADD COLUMN     "actorRole" "Role",
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "httpStatus" INTEGER,
ADD COLUMN     "outcome" "AdminAuditOutcome" NOT NULL DEFAULT 'SUCCEEDED',
ADD COLUMN     "targetType" TEXT,
ALTER COLUMN "targetId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "AdminAuditLog_createdAt_idx" ON "AdminAuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AdminAuditLog_actorRole_createdAt_idx" ON "AdminAuditLog"("actorRole", "createdAt");

COMMIT;
