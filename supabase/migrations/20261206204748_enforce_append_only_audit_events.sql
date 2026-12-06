-- Append-only audit trail: application roles may insert, but cannot rewrite or truncate history.
CREATE OR REPLACE FUNCTION public.prevent_audit_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit and security event records are append-only'
    USING ERRCODE = '55000';
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_audit_event_mutation() FROM PUBLIC;

CREATE TRIGGER "AuditLog_append_only"
BEFORE UPDATE OR DELETE ON public."AuditLog"
FOR EACH ROW
EXECUTE FUNCTION public.prevent_audit_event_mutation();

CREATE TRIGGER "AuditLog_no_truncate"
BEFORE TRUNCATE ON public."AuditLog"
FOR EACH STATEMENT
EXECUTE FUNCTION public.prevent_audit_event_mutation();

CREATE TRIGGER "SecurityEvent_append_only"
BEFORE UPDATE OR DELETE ON public."SecurityEvent"
FOR EACH ROW
EXECUTE FUNCTION public.prevent_audit_event_mutation();

CREATE TRIGGER "SecurityEvent_no_truncate"
BEFORE TRUNCATE ON public."SecurityEvent"
FOR EACH STATEMENT
EXECUTE FUNCTION public.prevent_audit_event_mutation();
