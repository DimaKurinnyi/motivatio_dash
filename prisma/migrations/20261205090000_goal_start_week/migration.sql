-- A goal that replaces another mid-plan starts in a later week; plans so far start every goal in week 1.
ALTER TABLE "Goal" ADD COLUMN     "startWeek" INTEGER NOT NULL DEFAULT 1;
