CREATE OR REPLACE FUNCTION public.get_lead_dispatch_candidates(p_limit int DEFAULT 300) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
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
      d.status AS dispatch_status, d.last_error, d.response_status, d.sent_at, d.attempts
    FROM leads l LEFT JOIN lead_dispatches d ON d.lead_id=l.id
    WHERE l.email IS NOT NULL OR l.phone IS NOT NULL
    ORDER BY l.created_at DESC LIMIT LEAST(p_limit, 1000)) r), '[]'::jsonb);
END $$;