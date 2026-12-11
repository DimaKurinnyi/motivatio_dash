-- CreateEnum
CREATE TYPE "WorkoutType" AS ENUM ('RUN', 'WALK', 'CYCLING', 'STRENGTH', 'SWIM', 'YOGA', 'OTHER');

-- CreateTable
CREATE TABLE "HealthDay" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "caloriesIn" INTEGER,
    "steps" INTEGER,
    "sleepHours" DOUBLE PRECISION,
    "weight" DOUBLE PRECISION,
    "energy" INTEGER,

    CONSTRAINT "HealthDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Workout" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "type" "WorkoutType" NOT NULL,
    "minutes" INTEGER NOT NULL,
    "caloriesOut" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Workout_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HealthDay_userId_date_key" ON "HealthDay"("userId", "date");

-- CreateIndex
CREATE INDEX "Workout_userId_date_idx" ON "Workout"("userId", "date");

-- AddForeignKey
ALTER TABLE "HealthDay" ADD CONSTRAINT "HealthDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Workout" ADD CONSTRAINT "Workout_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
