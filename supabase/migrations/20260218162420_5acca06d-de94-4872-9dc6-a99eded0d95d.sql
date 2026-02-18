
-- Add type column to daily_summaries to distinguish economy vs crypto archives
ALTER TABLE public.daily_summaries 
ADD COLUMN IF NOT EXISTS type text NOT NULL DEFAULT 'economy';

-- Update existing records to be economy type
UPDATE public.daily_summaries SET type = 'economy' WHERE type IS NULL OR type = '';

-- Create index for faster filtering by type
CREATE INDEX IF NOT EXISTS idx_daily_summaries_type ON public.daily_summaries(type);
CREATE INDEX IF NOT EXISTS idx_daily_summaries_type_date ON public.daily_summaries(type, summary_date DESC);
