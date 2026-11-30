CREATE OR REPLACE FUNCTION public.get_lead_dispatch_candidates(p_limit int DEFAULT 300) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'Access denied'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(r) FROM (
    SELECT l.id, l.first_name, l.last_name, l.email, l.phone, l.postal_code, l.city, l.needs, l.attribution, l.consent, l.created_at,
      (SELECT jsonb_build_object('reference', s.reference, 'snapshot', jsonb_build_object('inputs', s.snapshot->'inputs', 'optimal', jsonb_build_object('configRecommandee', s.snapshot->'optimal'->'configRecommandee')))
         FROM solar_simulations s WHERE s.lead_id=l.id ORDER BY s.created_at DESC LIMIT 1) AS sim,
      d.status AS dispatch_status, d.last_error, d.response_status, d.sent_at, d.attempts
    FROM leads l LEFT JOIN lead_dispatches d ON d.lead_id=l.id
    WHERE l.email IS NOT NULL OR l.phone IS NOT NULL
    ORDER BY l.created_at DESC LIMIT LEAST(p_limit, 1000)) r), '[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.get_lead_dispatch_candidates(int) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_lead_dispatch_candidates(int) TO authenticated;

CREATE OR REPLACE FUNCTION public.enqueue_lead_dispatches(p_ids uuid[]) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'Access denied'; END IF;
  IF array_length(p_ids,1) > 200 THEN RAISE EXCEPTION 'Too many'; END IF;
  INSERT INTO lead_dispatches(lead_id) SELECT id FROM leads WHERE id = ANY(p_ids)
  ON CONFLICT (lead_id) DO UPDATE SET status='pending', attempts=0, last_error=NULL, updated_at=now()
  WHERE lead_dispatches.status <> 'sending';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM public.kick_lead_dispatch();
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_lead_dispatches(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.enqueue_lead_dispatches(uuid[]) TO authenticated;