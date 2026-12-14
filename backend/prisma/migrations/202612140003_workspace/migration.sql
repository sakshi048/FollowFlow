BEGIN;
ALTER TABLE leads ADD COLUMN email text, ADD COLUMN phone text, ADD COLUMN source text NOT NULL DEFAULT 'Manual',
 ADD COLUMN priority text NOT NULL DEFAULT 'Medium' CHECK(priority IN ('High','Medium','Low')),
 ADD COLUMN notes text NOT NULL DEFAULT '', ADD COLUMN revision integer NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX live_email ON leads(lower(email)) WHERE email IS NOT NULL AND "archivedAt" IS NULL;
CREATE UNIQUE INDEX live_phone ON leads(phone) WHERE phone IS NOT NULL AND "archivedAt" IS NULL;
ALTER TABLE audit_logs ADD COLUMN module text NOT NULL DEFAULT 'System';
CREATE TABLE customers(id text PRIMARY KEY,"leadId" text NOT NULL UNIQUE REFERENCES leads(id) ON UPDATE CASCADE,created timestamptz(3) NOT NULL DEFAULT now());
INSERT INTO customers SELECT 'converted-'||id,id,"wonAt" FROM leads WHERE stage='Won';
CREATE TABLE restrictions(role "Role" NOT NULL,code text NOT NULL,PRIMARY KEY(role,code));
COMMIT;
