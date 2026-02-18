-- Add urgency_score column to news table
ALTER TABLE public.news
ADD COLUMN IF NOT EXISTS urgency_score INTEGER DEFAULT NULL;

-- Add a comment for clarity
COMMENT ON COLUMN public.news.urgency_score IS 'AI-assigned urgency score from 1-10. Articles with score >= 7 are considered important news.';
