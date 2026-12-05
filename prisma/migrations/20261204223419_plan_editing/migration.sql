-- AlterTable
ALTER TABLE "Goal" ADD COLUMN     "weeklyHours" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "GoalReplacement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "questions" JSONB,
    "answers" JSONB,
    "draft" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GoalReplacement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GoalReplacement_userId_key" ON "GoalReplacement"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "GoalReplacement_goalId_key" ON "GoalReplacement"("goalId");

-- AddForeignKey
ALTER TABLE "GoalReplacement" ADD CONSTRAINT "GoalReplacement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalReplacement" ADD CONSTRAINT "GoalReplacement_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: each goal's hours from the AI answer its plan was built from (goal order = index there)
UPDATE "Goal" g
SET "weeklyHours" = (p."rawAi" -> 'goals' -> g."order" ->> 'weeklyHours')::double precision
FROM "Plan" p
WHERE p."id" = g."planId"
  AND jsonb_typeof(p."rawAi" -> 'goals' -> g."order" -> 'weeklyHours') = 'number';

-- Plans archived before this column existed
UPDATE "Plan" SET "archivedAt" = "createdAt" WHERE "status" = 'ARCHIVED' AND "archivedAt" IS NULL;
