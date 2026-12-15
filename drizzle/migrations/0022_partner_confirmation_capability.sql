ALTER TABLE public.form_submissions
  ADD COLUMN IF NOT EXISTS confirmation_key_hash text;

ALTER TABLE public.form_submissions
  ADD CONSTRAINT form_submissions_confirmation_key_hash_format
  CHECK (
    confirmation_key_hash IS NULL
    OR confirmation_key_hash ~ '^[0-9a-f]{64}$'
  ) NOT VALID;

CREATE UNIQUE INDEX IF NOT EXISTS form_submissions_confirmation_key_hash_key
  ON public.form_submissions (confirmation_key_hash)
  WHERE confirmation_key_hash IS NOT NULL;

COMMENT ON COLUMN public.form_submissions.confirmation_key_hash IS
  'SHA-256 of the one-submission confirmation capability; the raw key is never stored.';