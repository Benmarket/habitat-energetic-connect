CREATE OR REPLACE FUNCTION public.lead_form_name(p_lead_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT c.name FROM leads l
  JOIN form_submissions f ON f.solar_simulation_id IN (SELECT id FROM solar_simulations WHERE lead_id = l.id)
     OR (lower(f.data->>'email') = lower(l.email) AND f.submitted_at BETWEEN l.created_at - interval '15 minutes' AND l.created_at + interval '15 minutes')
  JOIN form_configurations c ON c.id = f.form_id
  WHERE l.id = p_lead_id
  ORDER BY (f.solar_simulation_id IS NOT NULL) DESC, abs(extract(epoch FROM f.submitted_at - l.created_at)) LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION public.lead_form_name(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lead_form_name(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.get_lead_dispatch_candidates(p_limit integer DEFAULT 300)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'Access denied'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(r) FROM (
    SELECT l.id, l.first_name, l.last_name, l.email, l.phone, l.address, l.postal_code, l.city, l.property_type, l.is_owner, l.status AS lead_status, l.notes,
      l.needs, l.attribution, l.consent, l.created_at, l.updated_at,
      (SELECT count(*) FROM leads x WHERE (l.email <> '' AND lower(x.email) = lower(l.email))
         OR (l.phone IS NOT NULL AND length(regexp_replace(l.phone,'\D','','g')) >= 8 AND right(regexp_replace(x.phone,'\D','','g'),9) = right(regexp_replace(l.phone,'\D','','g'),9))) AS dup_count,
      (SELECT array_agg(DISTINCT pv.country) FROM page_views pv WHERE pv.visitor_id = l.attribution->>'visitor_id' AND pv.country IS NOT NULL) AS countries,
      (SELECT jsonb_build_object('reference', s.reference, 'device_type', s.device_type, 'browser', s.browser, 'ip_address', s.ip_address, 'snapshot', jsonb_build_object('inputs', s.snapshot->'inputs', 'optimal', jsonb_build_object('configRecommandee', s.snapshot->'optimal'->'configRecommandee')))
         FROM solar_simulations s WHERE s.lead_id=l.id ORDER BY s.created_at DESC LIMIT 1) AS sim,
      public.lead_form_name(l.id) AS form_name,
      d.status AS dispatch_status, d.last_error, d.response_status, d.sent_at, d.attempts
    FROM leads l LEFT JOIN lead_dispatches d ON d.lead_id=l.id
    WHERE l.email IS NOT NULL OR l.phone IS NOT NULL
    ORDER BY l.created_at DESC LIMIT LEAST(p_limit, 1000)) r), '[]'::jsonb);
END $function$;