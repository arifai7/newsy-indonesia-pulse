
-- Tambah unique constraint pada original_url untuk mencegah duplikasi di level database
ALTER TABLE public.news ADD CONSTRAINT news_original_url_unique UNIQUE (original_url);
