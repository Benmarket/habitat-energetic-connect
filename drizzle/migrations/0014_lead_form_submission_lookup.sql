CREATE OR REPLACE FUNCTION public.get_lead_form_submission(p_lead_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE l leads; r jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'Access denied'; END IF;
  SELECT * INTO l FROM leads WHERE id = p_lead_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT jsonb_build_object('form_name', c.name, 'form_identifier', c.form_identifier, 'submitted_at', f.submitted_at, 'data', f.data, 'status', f.status) INTO r
  FROM form_submissions f JOIN form_configurations c ON c.id = f.form_id
  WHERE f.solar_simulation_id IN (SELECT id FROM solar_simulations WHERE lead_id = l.id)
     OR (lower(f.data->>'email') = lower(l.email) AND f.submitted_at BETWEEN l.created_at - interval '15 minutes' AND l.created_at + interval '15 minutes')
  ORDER BY (f.solar_simulation_id IS NOT NULL) DESC, abs(extract(epoch FROM f.submitted_at - l.created_at)) LIMIT 1;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.get_lead_form_submission(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_lead_form_submission(uuid) TO authenticated;