CREATE OR REPLACE FUNCTION public.public_form_configurations()
RETURNS TABLE (
 id uuid, name text, form_identifier text, description text, fields_schema jsonb,
 send_confirmation_email boolean, include_signup_link boolean,
 created_at timestamptz, updated_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
 SELECT f.id, f.name, f.form_identifier, f.description, f.fields_schema,
        f.send_confirmation_email, f.include_signup_link, f.created_at, f.updated_at
 FROM public.form_configurations AS f;
$$;
REVOKE ALL ON FUNCTION public.public_form_configurations() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_form_configurations() TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.public_form_configurations() IS 'Read-only public form settings projection: never expose webhook settings or submission data.';
CREATE OR REPLACE VIEW public.form_configurations_public WITH (security_invoker = true) AS
 SELECT id, name, form_identifier, description, fields_schema,
        send_confirmation_email, include_signup_link, created_at, updated_at
 FROM public.public_form_configurations();
GRANT SELECT ON public.form_configurations_public TO anon, authenticated;
GRANT ALL ON public.form_configurations_public TO service_role;