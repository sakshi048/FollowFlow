CREATE TABLE "customer_contacts" (
 "id" TEXT PRIMARY KEY, "customerId" TEXT NOT NULL REFERENCES "customers"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
 "name" TEXT NOT NULL, "job" TEXT NOT NULL, "email" TEXT NOT NULL, "phone" TEXT NOT NULL,
 "archived" BOOLEAN NOT NULL DEFAULT false, "revision" INTEGER NOT NULL DEFAULT 0,
 CHECK ("email" <> '' OR "phone" <> '')
);
CREATE INDEX "customer_contacts_customerId_idx" ON "customer_contacts"("customerId");
CREATE TABLE "proposals" (
 "id" TEXT PRIMARY KEY, "customerId" TEXT REFERENCES "customers"("id") ON UPDATE CASCADE ON DELETE SET NULL,
 "leadId" TEXT REFERENCES "leads"("id") ON UPDATE CASCADE ON DELETE SET NULL,
 "title" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'Draft', "feedback" TEXT NOT NULL DEFAULT '',
 "revision" INTEGER NOT NULL DEFAULT 0, "created" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK (num_nonnulls("customerId","leadId")=1)
);
CREATE INDEX "proposals_leadId_idx" ON "proposals"("leadId");
CREATE INDEX "proposals_customerId_idx" ON "proposals"("customerId");
CREATE TABLE "quote_lines" (
 "proposalId" TEXT NOT NULL REFERENCES "proposals"("id") ON UPDATE CASCADE ON DELETE CASCADE,
 "position" INTEGER NOT NULL, "description" TEXT NOT NULL, "quantity" INTEGER NOT NULL CHECK ("quantity">0),
 "price" DECIMAL(14,2) NOT NULL CHECK ("price">=0), PRIMARY KEY ("proposalId","position")
);
