-- Day 1 design, PostgreSQL 18. Run only against an empty database.
BEGIN;
CREATE TABLE users (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name text NOT NULL, email text NOT NULL, password_hash text NOT NULL,
 manager_id bigint REFERENCES users, active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(manager_id <> id)
);
CREATE UNIQUE INDEX user_email ON users(lower(trim(email)));
CREATE TABLE roles (name text PRIMARY KEY);
INSERT INTO roles VALUES ('Admin'),('Manager'),('Sales'),('Support'),('Project');
CREATE TABLE permissions (code text PRIMARY KEY);
CREATE TABLE role_permissions (
 role_name text REFERENCES roles, permission text REFERENCES permissions,
 PRIMARY KEY(role_name,permission)
);
CREATE TABLE user_roles (
 user_id bigint REFERENCES users, role_name text REFERENCES roles,
 PRIMARY KEY(user_id,role_name)
);
CREATE TABLE tokens (
 digest text PRIMARY KEY, user_id bigint NOT NULL REFERENCES users,
 purpose text NOT NULL CHECK(purpose IN ('refresh','reset')),
 expires_at timestamptz NOT NULL, revoked_at timestamptz
);
CREATE TABLE leads (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name text NOT NULL CHECK(trim(name)<>''), company text NOT NULL,
 email text, phone text, source text NOT NULL, owner_id bigint NOT NULL REFERENCES users,
 value_inr numeric(14,2) NOT NULL CHECK(value_inr>=0),
 priority text NOT NULL DEFAULT 'Medium' CHECK(priority IN ('Low','Medium','High')),
 stage text NOT NULL DEFAULT 'New' CHECK(stage IN ('New','Contacted','Qualified','Proposal Sent','Negotiation','Won','Lost')),
 lost_reason text, archived_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(stage <> 'Lost' OR coalesce(trim(lost_reason),'')<>'')
);
CREATE INDEX lead_queue ON leads(owner_id,stage) WHERE archived_at IS NULL;
CREATE INDEX lead_email ON leads(lower(trim(email)));
CREATE TABLE follow_ups (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 lead_id bigint NOT NULL REFERENCES leads, owner_id bigint NOT NULL REFERENCES users,
 action text NOT NULL CHECK(trim(action)<>''), due_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','completed','cancelled')),
 outcome text, completed_at timestamptz,
 CHECK((status='completed')=(completed_at IS NOT NULL)),
 CHECK(status<>'completed' OR coalesce(trim(outcome),'')<>'')
);
CREATE UNIQUE INDEX pending_once ON follow_ups(lead_id) WHERE status='pending';
CREATE INDEX due_queue ON follow_ups(due_at,owner_id) WHERE status='pending';
CREATE TABLE customers (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 converted_lead_id bigint UNIQUE REFERENCES leads, owner_id bigint NOT NULL REFERENCES users,
 company text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
-- Verify final state after inserting both records or replacing a pending action.
CREATE FUNCTION check_queue() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE k bigint;
BEGIN
 IF TG_TABLE_NAME='leads' THEN k:=NEW.id;
 ELSIF TG_OP='DELETE' THEN k:=OLD.lead_id;
 ELSE
   k:=NEW.lead_id;
   IF TG_OP='UPDATE' AND OLD.lead_id<>k THEN RAISE EXCEPTION 'Cannot move history'; END IF;
 END IF;
 IF EXISTS (
   SELECT 1 FROM leads l LEFT JOIN follow_ups f ON f.lead_id=l.id AND f.status='pending'
   WHERE l.id=k AND (
    (l.archived_at IS NULL AND l.stage NOT IN ('Won','Lost')) <> (f.id IS NOT NULL)
    OR f.owner_id<>l.owner_id)
 ) THEN RAISE EXCEPTION 'Invalid pending follow-up for lead %',k USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER lead_queue_check AFTER INSERT OR UPDATE ON leads
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_queue();
CREATE CONSTRAINT TRIGGER action_queue_check AFTER INSERT OR UPDATE OR DELETE ON follow_ups
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_queue();
CREATE TABLE notes (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, lead_id bigint NOT NULL REFERENCES leads,
 author_id bigint NOT NULL REFERENCES users, body text NOT NULL, created_at timestamptz DEFAULT now()
);
CREATE TABLE tickets (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, customer_id bigint REFERENCES customers,
 subject text NOT NULL, description text, kind text NOT NULL, owner_id bigint NOT NULL REFERENCES users,
 priority text NOT NULL CHECK(priority IN ('Critical','High','Medium','Low')),
 status text NOT NULL DEFAULT 'Open' CHECK(status IN ('Open','Assigned','In Progress','Waiting for Response','Resolved','Closed')),
 created_at timestamptz NOT NULL DEFAULT now(), next_action text, due_at timestamptz,
 response_due_at timestamptz NOT NULL, resolution_due_at timestamptz NOT NULL,
 responded_at timestamptz, resolved_at timestamptz, summary text,
 CHECK(response_due_at<=resolution_due_at),
 CHECK(CASE WHEN status IN ('Resolved','Closed') THEN resolved_at IS NOT NULL AND coalesce(trim(summary),'')<>''
 ELSE due_at IS NOT NULL AND coalesce(trim(next_action),'')<>'' END)
);
CREATE INDEX ticket_queue ON tickets(owner_id,status,due_at);
CREATE TABLE ticket_comments (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, ticket_id bigint NOT NULL REFERENCES tickets,
 author_id bigint NOT NULL REFERENCES users, body text NOT NULL, internal boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE notifications (
 user_id bigint REFERENCES users, event_key text, message text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz, PRIMARY KEY(user_id,event_key)
);
CREATE TABLE audit_logs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id bigint REFERENCES users,
 entity text NOT NULL, entity_id bigint NOT NULL, action text NOT NULL,
 before_data jsonb, after_data jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX history ON audit_logs(entity,entity_id,created_at);
COMMIT;
