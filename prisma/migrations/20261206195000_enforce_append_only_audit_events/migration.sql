-- Audit and security event records are append-only.
-- Corrections must be represented by a new event, never by rewriting history.
CREATE OR REPLACE FUNCTION "prevent_audit_event_mutation"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit and security event records are append-only'
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER "AuditLog_append_only"
BEFORE UPDATE OR DELETE ON "AuditLog"
FOR EACH ROW
EXECUTE FUNCTION "prevent_audit_event_mutation"();

CREATE TRIGGER "SecurityEvent_append_only"
BEFORE UPDATE OR DELETE ON "SecurityEvent"
FOR EACH ROW
EXECUTE FUNCTION "prevent_audit_event_mutation"();
