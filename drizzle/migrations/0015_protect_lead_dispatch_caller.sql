CREATE TABLE public.lead_dispatch_credentials (singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton), token text NOT NULL DEFAULT (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')));
REVOKE ALL ON public.lead_dispatch_credentials FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.lead_dispatch_credentials TO service_role;
ALTER TABLE public.lead_dispatch_credentials ENABLE ROW LEVEL SECURITY;
INSERT INTO public.lead_dispatch_credentials(singleton) VALUES (true);
CREATE OR REPLACE FUNCTION public.kick_lead_dispatch() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE dispatch_token text;
BEGIN
 SELECT token INTO STRICT dispatch_token FROM public.lead_dispatch_credentials WHERE singleton = true;
 PERFORM net.http_post(url := 'https://ggucavhanqmdxjqdbcnw.supabase.co/functions/v1/lead-dispatch', headers := jsonb_build_object('Content-Type', 'application/json', 'x-lead-dispatch-token', dispatch_token), body := '{}'::jsonb);
EXCEPTION WHEN OTHERS THEN NULL;
END $function$;
REVOKE ALL ON FUNCTION public.kick_lead_dispatch() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kick_lead_dispatch() TO service_role;
COMMENT ON TABLE public.lead_dispatch_credentials IS 'Internal dispatch capability. No client access; read only by server dispatch and database triggers.';