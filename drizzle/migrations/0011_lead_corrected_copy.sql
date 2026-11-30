CREATE OR REPLACE FUNCTION public.create_corrected_lead(p_source uuid, p_changes jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE src leads; new_id uuid;
  f text := nullif(trim(p_changes->>'first_name'),''); l text := nullif(trim(p_changes->>'last_name'),'');
  e text := nullif(trim(p_changes->>'email'),''); ph text := nullif(trim(p_changes->>'phone'),'');
  pc text := nullif(trim(p_changes->>'postal_code'),''); c text := nullif(trim(p_changes->>'city'),'');
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN RAISE EXCEPTION 'Access denied'; END IF;
  SELECT * INTO src FROM leads WHERE id = p_source;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found'; END IF;
  IF e IS NOT NULL AND e !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' THEN RAISE EXCEPTION 'Invalid email'; END IF;
  IF ph IS NOT NULL AND ph !~ '^[\d\s+\-().]{8,30}$' THEN RAISE EXCEPTION 'Invalid phone'; END IF;
  INSERT INTO leads (first_name, last_name, email, phone, address, postal_code, city, property_type, is_owner, needs, latitude, longitude, status, notes, attribution, consent)
  VALUES (coalesce(f, src.first_name), coalesce(l, src.last_name), coalesce(e, src.email), coalesce(ph, src.phone), src.address,
    coalesce(pc, src.postal_code), coalesce(c, src.city), src.property_type, src.is_owner,
    CASE WHEN p_changes ? 'needs' THEN ARRAY(SELECT jsonb_array_elements_text(p_changes->'needs')) ELSE src.needs END,
    src.latitude, src.longitude, src.status,
    trim(coalesce(src.notes,'') || E'\nCopie corrigée de la fiche ' || src.id || ' le ' || to_char(now(),'DD/MM/YYYY HH24:MI')),
    coalesce(src.attribution,'{}'::jsonb) || jsonb_build_object('copied_from', src.id), src.consent)
  RETURNING id INTO new_id;
  RETURN new_id;
END $$;
REVOKE ALL ON FUNCTION public.create_corrected_lead(uuid, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_corrected_lead(uuid, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.queue_lead_dispatch() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email IS NULL AND NEW.phone IS NULL THEN RETURN NEW; END IF;
  -- Corrected copies are sent manually from the admin page, never automatically.
  IF NEW.attribution ? 'copied_from' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.email IS NOT DISTINCT FROM OLD.email AND NEW.phone IS NOT DISTINCT FROM OLD.phone
     AND NEW.first_name IS NOT DISTINCT FROM OLD.first_name AND NEW.last_name IS NOT DISTINCT FROM OLD.last_name THEN RETURN NEW; END IF;
  INSERT INTO public.lead_dispatches(lead_id) VALUES (NEW.id)
  ON CONFLICT (lead_id) DO UPDATE SET status='pending', attempts=0, last_error=NULL, updated_at=now();
  PERFORM public.kick_lead_dispatch();
  RETURN NEW;
END $$;