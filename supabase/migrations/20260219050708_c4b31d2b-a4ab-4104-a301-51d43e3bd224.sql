-- Add is_global column to news table for global news (Bloomberg, WSJ, FT, CNBC, Reuters, Caixin)
ALTER TABLE public.news ADD COLUMN IF NOT EXISTS is_global boolean NOT NULL DEFAULT false;

-- Add index for performance
CREATE INDEX IF NOT EXISTS idx_news_is_global ON public.news (is_global);
