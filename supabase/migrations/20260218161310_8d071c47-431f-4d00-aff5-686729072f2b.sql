-- Tambah kolom is_crypto ke tabel news
ALTER TABLE public.news ADD COLUMN IF NOT EXISTS is_crypto boolean NOT NULL DEFAULT false;

-- Index untuk query performa lebih cepat
CREATE INDEX IF NOT EXISTS idx_news_is_crypto ON public.news(is_crypto);
CREATE INDEX IF NOT EXISTS idx_news_is_crypto_published ON public.news(is_crypto, published_at DESC);