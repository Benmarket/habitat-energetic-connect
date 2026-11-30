CREATE OR REPLACE FUNCTION public.get_solar_funnel_stats(p_start timestamptz, p_end timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'Access denied'; END IF;
  SELECT jsonb_build_object(
    'opened', COUNT(*),
    'with_contact', COUNT(*) FILTER (WHERE email IS NOT NULL),
    'steps', (SELECT jsonb_agg(jsonb_build_object('step', g, 'reached', (SELECT COUNT(*) FROM simulator_tracking_sessions s2 WHERE s2.simulator_id='solaire' AND s2.created_at BETWEEN p_start AND p_end AND s2.max_step >= g)) ORDER BY g) FROM generate_series(1,10) g)
  ) INTO v
  FROM simulator_tracking_sessions WHERE simulator_id='solaire' AND created_at BETWEEN p_start AND p_end;
  RETURN v || jsonb_build_object(
    'saved', (SELECT COUNT(*) FROM solar_simulations WHERE created_at BETWEEN p_start AND p_end),
    'saved_with_lead', (SELECT COUNT(*) FROM solar_simulations WHERE lead_id IS NOT NULL AND created_at BETWEEN p_start AND p_end));
END $$;
REVOKE EXECUTE ON FUNCTION public.get_solar_funnel_stats(timestamptz, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_solar_funnel_stats(timestamptz, timestamptz) TO authenticated, service_role;