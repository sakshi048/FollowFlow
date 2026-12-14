BEGIN;
-- CreateTable
CREATE TABLE "leads" (
    "id" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'New',
    "value" DECIMAL(14,2) NOT NULL,
    "created" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "wonAt" TIMESTAMPTZ(3),
    "booked" DECIMAL(14,2),
    "lostReason" TEXT,
    "archivedAt" TIMESTAMPTZ(3),

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_ups" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "due" TIMESTAMPTZ(3) NOT NULL,
    "completed" TIMESTAMPTZ(3),
    "outcome" TEXT,
    "cancelled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_policies" (
    "priority" TEXT NOT NULL,
    "responseMinutes" INTEGER NOT NULL,
    "resolutionMinutes" INTEGER NOT NULL,

    CONSTRAINT "sla_policies_pkey" PRIMARY KEY ("priority")
);

-- CreateTable
CREATE TABLE "tickets" (
    "id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Open',
    "created" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responseDue" TIMESTAMPTZ(3) NOT NULL,
    "resolutionDue" TIMESTAMPTZ(3) NOT NULL,
    "responded" TIMESTAMPTZ(3),
    "resolved" TIMESTAMPTZ(3),
    "summary" TEXT,
    "nextAction" TEXT,

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "leads_stage_ownerId_idx" ON "leads"("stage", "ownerId");

-- CreateIndex
CREATE INDEX "leads_wonAt_idx" ON "leads"("wonAt");

-- CreateIndex
CREATE INDEX "follow_ups_ownerId_due_idx" ON "follow_ups"("ownerId", "due");

-- CreateIndex
CREATE INDEX "tickets_ownerId_status_idx" ON "tickets"("ownerId", "status");

-- CreateIndex
CREATE INDEX "tickets_resolutionDue_idx" ON "tickets"("resolutionDue");

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_priority_fkey" FOREIGN KEY ("priority") REFERENCES "sla_policies"("priority") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE leads ADD CHECK (stage IN ('New','Contacted','Qualified','Proposal Sent','Negotiation','Won','Lost')),
 ADD CHECK (value>=0 AND (booked IS NULL OR booked>=0)),
 ADD CHECK (CASE WHEN stage='Won' THEN "wonAt" IS NOT NULL AND booked IS NOT NULL AND "wonAt">=created ELSE "wonAt" IS NULL AND booked IS NULL END),
 ADD CHECK (stage!='Lost' OR COALESCE(trim("lostReason"),'')!='');
CREATE UNIQUE INDEX single_pending ON follow_ups ("leadId") WHERE completed IS NULL AND NOT cancelled;
ALTER TABLE follow_ups ADD CHECK (trim(action)<>'' AND (completed IS NULL OR (NOT cancelled AND COALESCE(trim(outcome),'')<>'')));
CREATE FUNCTION validate_followup() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE k text;
BEGIN
 IF TG_TABLE_NAME='leads' THEN k:=NEW.id;
 ELSIF TG_OP='DELETE' THEN k:=OLD."leadId";
 ELSE
  k:=NEW."leadId";
  IF TG_OP='UPDATE' AND OLD."leadId"<>k THEN RAISE EXCEPTION 'Cannot move history'; END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM leads l LEFT JOIN follow_ups f ON f."leadId"=l.id AND f.completed IS NULL AND NOT f.cancelled
 WHERE l.id=k AND ((l."archivedAt" IS NULL AND l.stage NOT IN ('Won','Lost'))<>(f.id IS NOT NULL) OR f."ownerId"<>l."ownerId"))
 THEN RAISE EXCEPTION 'Open lead requires a matching action'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER lead_check AFTER INSERT OR UPDATE ON leads DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_followup();
CREATE CONSTRAINT TRIGGER action_check AFTER INSERT OR UPDATE OR DELETE ON follow_ups DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_followup();
ALTER TABLE sla_policies ADD CHECK ("responseMinutes">0 AND "resolutionMinutes">="responseMinutes");
INSERT INTO sla_policies VALUES ('Critical',30,240),('High',60,480),('Medium',240,1440),('Low',480,2880);
ALTER TABLE tickets ADD CHECK (status IN ('Open','Assigned','In Progress','Waiting for Response','Resolved','Closed')),
 ADD CHECK (created<="responseDue" AND "responseDue"<="resolutionDue" AND (responded IS NULL OR responded>=created)),
 ADD CHECK (CASE WHEN status IN ('Resolved','Closed') THEN responded IS NOT NULL AND resolved IS NOT NULL AND resolved>=responded AND COALESCE(trim(summary),'')<>'' ELSE resolved IS NULL AND COALESCE(trim("nextAction"),'')<>'' END);
COMMIT;
