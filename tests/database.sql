BEGIN;
INSERT INTO users(name,email,password_hash) VALUES ('Example','a@example.test','fixture');
INSERT INTO leads(name,company,source,owner_id,value_inr) VALUES ('A','Example','Web',1,100);
INSERT INTO follow_ups(lead_id,owner_id,action,due_at) VALUES (1,1,'Call',now());
SET CONSTRAINTS ALL IMMEDIATE;
DO $$
BEGIN
 BEGIN
  DELETE FROM follow_ups;
  RAISE EXCEPTION 'missing action accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  UPDATE leads SET stage='Lost';
  RAISE EXCEPTION 'missing reason accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  UPDATE follow_ups SET status='completed',completed_at=now();
  RAISE EXCEPTION 'missing outcome accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
SET CONSTRAINTS ALL DEFERRED;
UPDATE follow_ups SET status='cancelled';
UPDATE leads SET stage='Won';
INSERT INTO customers(converted_lead_id,owner_id,company) VALUES (1,1,'Example');
SET CONSTRAINTS ALL IMMEDIATE;
DO $$
BEGIN
 BEGIN
  INSERT INTO customers(converted_lead_id,owner_id,company) VALUES (1,1,'Example');
  RAISE EXCEPTION 'duplicate conversion accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
INSERT INTO notifications(user_id,event_key,message)
 VALUES (1,'a','Due'),(1,'a','Due') ON CONFLICT DO NOTHING;
DO $$ BEGIN IF (SELECT count(*) FROM notifications)<>1 THEN RAISE EXCEPTION 'duplicate'; END IF; END $$;
ROLLBACK;
