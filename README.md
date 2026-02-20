# Baca Ekonomi — Agregator Berita Ekonomi Indonesia

Agregator berita ekonomi real-time yang mengumpulkan berita dari berbagai sumber Indonesia dan global, dilengkapi ringkasan AI dan notifikasi Telegram.

## 🏗️ Teknologi

- **Frontend**: React + Vite + TypeScript + Tailwind CSS + shadcn/ui
- **Backend**: Supabase (Database, Edge Functions, Realtime)
- **AI**: Google Gemini (via Google AI Studio atau Lovable AI Gateway)
- **Hosting**: Vercel (frontend) + Supabase (backend)

## 📁 Arsitektur

```
src/                    # Frontend React
├── components/         # Komponen UI
├── hooks/              # Custom hooks (data fetching)
├── pages/              # Halaman utama
├── contexts/           # Context (bahasa, dll)
└── integrations/       # Supabase client

supabase/functions/     # Backend Edge Functions
├── fetch-news/         # Tarik berita domestik (RSS)
├── fetch-crypto-news/  # Tarik berita kripto (RSS)
├── fetch-global-news/  # Tarik berita global (RSS)
├── create-digest/      # Buat rangkuman per batch
├── create-crypto-digest/ # Rangkuman kripto per batch
├── create-daily-summary/ # Arsip ringkasan harian
├── translate-news/     # Terjemahan artikel (EN↔ID)
└── send-to-telegram/   # Kirim notifikasi Telegram
```

## 🚀 Deploy Mandiri (Self-Hosting)

### Prasyarat

- Akun [GitHub](https://github.com)
- Akun [Vercel](https://vercel.com) (gratis)
- Akun [Supabase](https://supabase.com) (gratis)
- API Key [Google AI Studio](https://aistudio.google.com/apikey) (gratis)

### Langkah 1: Setup Supabase

1. Buat project baru di [Supabase Dashboard](https://supabase.com/dashboard)
2. Buka **SQL Editor** dan jalankan migrasi database:
   - Semua file `.sql` di folder `supabase/migrations/` harus dijalankan secara berurutan
3. Catat:
   - **Project URL** (Settings → API → Project URL)
   - **Anon Key** (Settings → API → `anon` key)
   - **Service Role Key** (Settings → API → `service_role` key)

### Langkah 2: Setup Secrets di Supabase

Buka **Settings → Edge Functions → Secrets** dan tambahkan:

| Secret | Keterangan |
|--------|-----------|
| `GEMINI_API_KEY` | API key dari [Google AI Studio](https://aistudio.google.com/apikey) |
| `TELEGRAM_BOT_TOKEN` | (Opsional) Token dari @BotFather di Telegram |

> **Catatan:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` sudah otomatis tersedia di Edge Functions.

### Langkah 3: Deploy Edge Functions

```bash
# Install Supabase CLI
npm install -g supabase

# Login
supabase login

# Link ke project
supabase link --project-ref YOUR_PROJECT_ID

# Deploy semua functions
supabase functions deploy fetch-news --no-verify-jwt
supabase functions deploy fetch-crypto-news --no-verify-jwt
supabase functions deploy fetch-global-news --no-verify-jwt
supabase functions deploy create-digest --no-verify-jwt
supabase functions deploy create-crypto-digest --no-verify-jwt
supabase functions deploy create-daily-summary --no-verify-jwt
supabase functions deploy translate-news --no-verify-jwt
supabase functions deploy send-to-telegram --no-verify-jwt
```

### Langkah 4: Setup Cron Jobs (Automasi)

Jalankan SQL berikut di **SQL Editor** Supabase (ganti `YOUR_PROJECT_REF` dan `YOUR_ANON_KEY`):

```sql
-- Aktifkan extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Tarik berita setiap 1 menit
SELECT cron.schedule('fetch-news', '* * * * *', $$
  SELECT net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/fetch-news',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer YOUR_ANON_KEY"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
$$);

SELECT cron.schedule('fetch-crypto-news', '* * * * *', $$
  SELECT net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/fetch-crypto-news',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer YOUR_ANON_KEY"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
$$);

SELECT cron.schedule('fetch-global-news', '* * * * *', $$
  SELECT net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/fetch-global-news',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer YOUR_ANON_KEY"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
$$);

-- Buat rangkuman setiap 10 menit
SELECT cron.schedule('create-digest', '*/10 * * * *', $$
  SELECT net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/create-digest',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer YOUR_ANON_KEY"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
$$);

SELECT cron.schedule('create-crypto-digest', '*/10 * * * *', $$
  SELECT net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/create-crypto-digest',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer YOUR_ANON_KEY"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
$$);

-- Arsip harian jam 01:00 WIB (18:00 UTC)
SELECT cron.schedule('create-daily-summary', '0 18 * * *', $$
  SELECT net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/create-daily-summary',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer YOUR_ANON_KEY"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
$$);
```

### Langkah 5: Deploy Frontend ke Vercel

1. Push kode ke GitHub
2. Buka [Vercel](https://vercel.com), klik **Add New Project**
3. Import repository dari GitHub
4. Tambahkan **Environment Variables** di Vercel:

| Variable | Nilai |
|----------|-------|
| `VITE_SUPABASE_URL` | `https://YOUR_PROJECT_REF.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Anon key dari Supabase |
| `VITE_SUPABASE_PROJECT_ID` | Project ID dari Supabase |

5. Klik **Deploy**

### Langkah 6: Verifikasi

- Buka website di URL Vercel
- Pastikan berita muncul dalam 1-2 menit
- Cek **Supabase Dashboard → Edge Functions → Logs** untuk monitoring

## 🔧 Development Lokal

```bash
git clone <repo-url>
cd <project>
npm install
cp .env.example .env   # Edit dengan nilai Supabase Anda
npm run dev
```

## 📝 Catatan Penting

### AI Provider
Edge Functions mendukung 2 provider AI secara otomatis:
1. **Google AI Studio** (via `GEMINI_API_KEY`) — Gratis, recommended untuk self-hosting
2. **Lovable AI Gateway** (via `LOVABLE_API_KEY`) — Hanya di dalam Lovable

Sistem akan memilih `GEMINI_API_KEY` terlebih dahulu. Jika tidak ada, fallback ke `LOVABLE_API_KEY`. Jika keduanya tidak tersedia, berita tetap disimpan tanpa ringkasan AI.

### Telegram (Opsional)
Untuk notifikasi Telegram, ubah `chat_id` di `supabase/functions/send-to-telegram/index.ts` sesuai channel/grup Anda.
