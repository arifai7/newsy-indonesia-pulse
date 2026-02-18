-- Tambah kolom is_digest dan source_count ke tabel news
ALTER TABLE public.news 
ADD COLUMN IF NOT EXISTS is_digest boolean NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS source_count integer DEFAULT 1,
ADD COLUMN IF NOT EXISTS digested_at timestamp with time zone DEFAULT null;

-- Index untuk query digest
CREATE INDEX IF NOT EXISTS idx_news_is_digest ON public.news(is_digest);
CREATE INDEX IF NOT EXISTS idx_news_digested_at ON public.news(digested_at);