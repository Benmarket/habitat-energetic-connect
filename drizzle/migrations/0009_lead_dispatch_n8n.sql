CREATE TABLE public.lead_dispatches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL UNIQUE REFERENCES public.leads(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','failed')),
  attempts int NOT NULL DEFAULT 0,
  last_error text,
  response_status int,
  source_label text,
  produit text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.lead_dispatches TO service_role;
ALTER TABLE public.lead_dispatches ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.kick_lead_dispatch() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM net.http_post(
    url := 'https://ggucavhanqmdxjqdbcnw.supabase.co/functions/v1/lead-dispatch',
    headers := '{"Content-Type":"application/json","apikey":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdndWNhdmhhbnFtZHhqcWRiY253Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjMzNDU3NDksImV4cCI6MjA3ODkyMTc0OX0.6m4V6vfe64Oxsmc1TVT62zw-Fi6LJ2NPiGv1O-la2O8"}'::jsonb,
    body := '{}'::jsonb);
EXCEPTION WHEN OTHERS THEN NULL;
END $$;
REVOKE ALL ON FUNCTION public.kick_lead_dispatch() FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.queue_lead_dispatch() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email IS NULL AND NEW.phone IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.email IS NOT DISTINCT FROM OLD.email AND NEW.phone IS NOT DISTINCT FROM OLD.phone
     AND NEW.first_name IS NOT DISTINCT FROM OLD.first_name AND NEW.last_name IS NOT DISTINCT FROM OLD.last_name THEN RETURN NEW; END IF;
  INSERT INTO public.lead_dispatches(lead_id) VALUES (NEW.id)
  ON CONFLICT (lead_id) DO UPDATE SET status='pending', attempts=0, last_error=NULL, updated_at=now();
  PERFORM public.kick_lead_dispatch();
  RETURN NEW;
END $$;
CREATE TRIGGER leads_queue_dispatch AFTER INSERT OR UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.queue_lead_dispatch();

CREATE OR REPLACE FUNCTION public.get_lead_dispatches(p_limit int DEFAULT 100) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'Access denied'; END IF;
  RETURN jsonb_build_object(
    'stats', (SELECT jsonb_object_agg(status, n) FROM (SELECT status, count(*) n FROM lead_dispatches GROUP BY status) s),
    'rows', COALESCE((SELECT jsonb_agg(r) FROM (
      SELECT d.id, d.status, d.attempts, d.last_error, d.response_status, d.source_label, d.produit, d.sent_at, d.created_at,
             trim(coalesce(l.first_name,'')||' '||coalesce(l.last_name,'')) AS nom, l.email, l.phone, l.postal_code
      FROM lead_dispatches d JOIN leads l ON l.id=d.lead_id ORDER BY d.created_at DESC LIMIT LEAST(p_limit,500)) r), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.get_lead_dispatches(int) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_lead_dispatches(int) TO authenticated;

CREATE OR REPLACE FUNCTION public.retry_lead_dispatch(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'Access denied'; END IF;
  UPDATE lead_dispatches SET status='pending', attempts=0, updated_at=now() WHERE id=p_id;
  PERFORM public.kick_lead_dispatch();
END $$;
REVOKE ALL ON FUNCTION public.retry_lead_dispatch(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.retry_lead_dispatch(uuid) TO authenticated;

SELECT cron.schedule('lead-dispatch-backstop', '0 * * * *', $$SELECT public.kick_lead_dispatch() WHERE EXISTS (SELECT 1 FROM public.lead_dispatches WHERE status IN ('pending','failed') AND attempts < 6)$$);