CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    (auth.uid() IS NOT NULL AND (
      auth.uid() = _user_id
      OR EXISTS (
        SELECT 1 FROM public.user_roles caller_roles
        WHERE caller_roles.user_id = auth.uid()
          AND caller_roles.role = 'super_admin'::public.app_role
      )
    ))
    OR (auth.jwt() ->> 'role') = 'service_role'
  ) AND EXISTS (
    SELECT 1 FROM public.user_roles target_roles
    WHERE target_roles.user_id = _user_id
      AND target_roles.role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.has_role(_role public.app_role, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, _role);
$$;

CREATE OR REPLACE FUNCTION public.has_permission(_user_id uuid, _permission_code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    (auth.uid() IS NOT NULL AND (
      auth.uid() = _user_id
      OR EXISTS (
        SELECT 1 FROM public.user_roles caller_roles
        WHERE caller_roles.user_id = auth.uid()
          AND caller_roles.role = 'super_admin'::public.app_role
      )
    ))
    OR (auth.jwt() ->> 'role') = 'service_role'
  ) AND EXISTS (
    SELECT 1
    FROM public.user_permissions target_permissions
    JOIN public.permissions permission ON permission.id = target_permissions.permission_id
    WHERE target_permissions.user_id = _user_id
      AND permission.code = _permission_code
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(_permission_code text, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_permission(_user_id, _permission_code);
$$;

CREATE OR REPLACE FUNCTION public.enforce_ad_analytics_rate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recent_count integer;
BEGIN
  IF NEW.visitor_id IS NOT NULL AND NEW.visitor_id <> '' THEN
    SELECT COUNT(*) INTO recent_count
    FROM public.ad_analytics
    WHERE visitor_id = NEW.visitor_id
      AND created_at > now() - interval '1 hour';
    IF recent_count >= 50 THEN
      RAISE EXCEPTION 'ad_analytics_rate_limit';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP POLICY IF EXISTS "Rate limited ad analytics insertion" ON public.ad_analytics;
CREATE POLICY "Public ad analytics insertion"
ON public.ad_analytics
FOR INSERT
TO public
WITH CHECK (true);

DROP TRIGGER IF EXISTS enforce_ad_analytics_rate ON public.ad_analytics;
CREATE TRIGGER enforce_ad_analytics_rate
BEFORE INSERT ON public.ad_analytics
FOR EACH ROW
EXECUTE FUNCTION public.enforce_ad_analytics_rate();

REVOKE ALL ON FUNCTION public.check_ad_analytics_rate(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_ad_analytics_rate(text) TO service_role;

CREATE OR REPLACE FUNCTION public.check_password_reset_rate(p_email text, p_ip text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  email_count integer;
  ip_count integer;
BEGIN
  SELECT
    COUNT(*) FILTER (WHERE lower(email) = lower(p_email)),
    COUNT(*) FILTER (WHERE p_ip IS NOT NULL AND ip_address = p_ip)
  INTO email_count, ip_count
  FROM public.password_reset_tokens
  WHERE created_at > now() - interval '1 hour';

  RETURN email_count < 1 AND ip_count < 5;
END;
$$;