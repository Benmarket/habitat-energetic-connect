REVOKE ALL ON FUNCTION public.check_password_reset_rate(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_password_reset_rate(text, text) TO service_role;