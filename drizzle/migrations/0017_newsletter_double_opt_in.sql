ALTER TABLE public.newsletter_subscribers
  ADD COLUMN confirmation_required boolean NOT NULL DEFAULT true,
  ADD COLUMN confirmed_at timestamptz,
  ADD COLUMN confirmation_token_hash text,
  ADD COLUMN confirmation_email_sent_at timestamptz,
  ADD COLUMN confirmation_email_status text NOT NULL DEFAULT 'pending'
    CHECK (confirmation_email_status IN ('pending','sent','failed','not_required'));

UPDATE public.newsletter_subscribers
  SET confirmation_required = false, confirmation_email_status = 'not_required';

CREATE UNIQUE INDEX newsletter_subscribers_confirm_hash_idx
  ON public.newsletter_subscribers (confirmation_token_hash)
  WHERE confirmation_token_hash IS NOT NULL;

DROP POLICY "Rate limited newsletter subscription" ON public.newsletter_subscribers;
CREATE POLICY "Rate limited newsletter subscription" ON public.newsletter_subscribers
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    public.check_newsletter_rate(email)
    AND status = 'active'
    AND confirmation_required = true
    AND confirmed_at IS NULL
    AND confirmation_token_hash IS NULL
    AND confirmation_email_sent_at IS NULL
    AND confirmation_email_status = 'pending'
  );