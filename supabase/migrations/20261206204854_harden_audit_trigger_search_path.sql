-- Pin the trigger function search path to avoid object-shadowing attacks.
CREATE OR REPLACE FUNCTION public.prevent_audit_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Audit and security event records are append-only'
    USING ERRCODE = '55000';
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_audit_event_mutation() FROM PUBLIC;
