CREATE TABLE "planner_items" (
 "id" TEXT PRIMARY KEY,
 "ownerId" TEXT NOT NULL REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
 "kind" TEXT NOT NULL CHECK ("kind" IN ('Event','Task','Note')),
 "title" TEXT NOT NULL,
 "details" TEXT NOT NULL,
 "due" TIMESTAMPTZ(3) NOT NULL,
 "minutes" INTEGER NOT NULL CHECK (("kind"='Event' AND "minutes" BETWEEN 1 AND 1440) OR ("kind"<>'Event' AND "minutes"=0)),
 "high" BOOLEAN NOT NULL DEFAULT false,
 "done" BOOLEAN NOT NULL DEFAULT false,
 "revision" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX "planner_items_ownerId_due_idx" ON "planner_items"("ownerId","due");
