DROP POLICY IF EXISTS "Public ad analytics insertion" ON public.ad_analytics;
CREATE POLICY "Validated public ad analytics insertion"
ON public.ad_analytics
FOR INSERT
TO public
WITH CHECK (
  event_type IN ('view', 'click', 'conversion')
  AND visitor_id IS NOT NULL
  AND char_length(visitor_id) BETWEEN 1 AND 100
  AND (region_code IS NULL OR char_length(region_code) <= 30)
);