CREATE OR REPLACE FUNCTION public.partner_application_form_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id
  FROM public.form_configurations
  WHERE form_identifier = 'partner-application'
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.partner_application_form_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_application_form_id() TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.partner_application_form_id() IS
  'Returns only the partner form UUID needed for a public submission; no private configuration is exposed.';