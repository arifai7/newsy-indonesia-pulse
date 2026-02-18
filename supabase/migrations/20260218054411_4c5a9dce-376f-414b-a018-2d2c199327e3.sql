-- Create rate limit table for fetch-news function
CREATE TABLE IF NOT EXISTS public.rate_limit (
  ip_address TEXT PRIMARY KEY,
  last_call TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  call_count INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.rate_limit ENABLE ROW LEVEL SECURITY;

-- No public access needed - only service role can access this table
-- Service role bypasses RLS, so no policies needed for edge function usage
