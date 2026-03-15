import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const RSS_FEEDS = [
  { url: "https://www.cnbcindonesia.com/rss", source: "CNBC Indonesia" },
  { url: "https://www.cnbcindonesia.com/market/rss", source: "CNBC Indonesia" },
  { url: "https://finance.detik.com/rss", source: "Detik Finance" },
  { url: "https://www.bisnis.com/rss", source: "Bisnis.com" },
  { url: "https://finansial.bisnis.com/rss", source: "Bisnis.com" },
  { url: "https://market.bisnis.com/rss", source: "Bisnis.com" },
  { url: "https://ekonomi.bisnis.com/rss", source: "Bisnis.com" },
  { url: "https://katadata.co.id/rss", source: "Katadata" },
  { url: "https://rss.kontan.co.id/news/finansial", source: "Kontan" },
  { url: "https://rss.kontan.co.id/news/investasi", source: "Kontan" },
  { url: "https://rss.kontan.co.id/news/ekonomi", source: "Kontan" },
  { url: "https://rss.kontan.co.id/news/pasar-modal", source: "Kontan" },
  { url: "https://www.bloombergtechnoz.com/rss", source: "Bloomberg Technoz" },
];

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  "IHSG": ["ihsg", "bursa saham", "indeks harga", "bei", "idx", "emiten", "saham"],
  "Rupiah": ["rupiah", "kurs", "usd", "dolar", "valas", "nilai tukar"],
  "Crypto": ["bitcoin", "crypto", "kripto", "ethereum", "blockchain", "nft"],
  "Komoditas": ["emas", "minyak", "batu bara", "sawit", "nikel", "komoditas", "cpo"],
  "Regulasi": ["ojk", "bi ", "bank indonesia", "regulasi", "kebijakan", "aturan", "peraturan"],
  "Saham": ["saham", "emiten", "ipo", "tbk", "dividen", "rights issue"],
  "Global": ["fed", "wall street", "dow jones", "nasdaq", "global", "as ", "china", "eropa"],
  "Makro": ["inflasi", "gdp", "pdb", "apbn", "ekspor", "impor", "neraca", "pertumbuhan ekonomi"],
};

function detectCategory(title: string, content: string): string {
  const text = (title + " " + content).toLowerCase();
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some(kw => text.includes(kw))) {
      return category;
    }
  }
  return "Makro";
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

interface AIProvider { url: string; headers: Record<string, string>; model: string; name: string }

/**
 * Returns ALL available AI providers in priority order.
 * Lovable AI first, then Gemini as fallback.
 */
function getAllAIProviders(): AIProvider[] {
  const providers: AIProvider[] = [];
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  if (lovableKey) {
    providers.push({
      name: "Lovable",
      url: "https://ai.gateway.lovable.dev/v1/chat/completions",
      headers: { Authorization: `Bearer ${lovableKey}`, "Content-Type": "application/json" },
      model: "google/gemini-2.5-flash-lite",
    });
  }
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (geminiKey) {
    providers.push({
      name: "Gemini",
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      headers: { Authorization: `Bearer ${geminiKey}`, "Content-Type": "application/json" },
      model: "gemini-2.5-flash-lite",
    });
  }
  const deepseekKey = Deno.env.get("DEEPSEEK_API_KEY");
  if (deepseekKey) {
    providers.push({
      name: "DeepSeek",
      url: "https://api.deepseek.com/chat/completions",
      headers: { Authorization: `Bearer ${deepseekKey}`, "Content-Type": "application/json" },
      model: "deepseek-chat",
    });
  }
  const byteplusKey = Deno.env.get("BYTEPLUS_API_KEY");
  if (byteplusKey) {
    providers.push({
      name: "BytePlus",
      url: "https://ark.ap-southeast.bytepluses.com/api/v3/chat/completions",
      headers: { Authorization: `Bearer ${byteplusKey}`, "Content-Type": "application/json" },
      model: "deepseek-v3-241226",
    });
  }
  return providers;
}

/**
 * Call AI with automatic provider fallback.
 * Tries each provider in order; falls back on 402, 429, or errors.
 */
async function callAIWithFallback(
  providers: AIProvider[],
  messages: Array<{ role: string; content: string }>,
  maxTokens: number
): Promise<{ content: string; provider: string } | null> {
  for (const provider of providers) {
    const MAX_RETRIES = provider.name === "Gemini" ? 1 : 0; // Only 1 retry to avoid timeout before DeepSeek/BytePlus
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const response = await fetch(provider.url, {
          method: "POST",
          headers: provider.headers,
          body: JSON.stringify({
            model: provider.model,
            messages,
            max_tokens: maxTokens,
          }),
        });

        if (response.status === 402) {
          console.warn(`${provider.name} returned 402 (payment required), trying next provider...`);
          await response.text();
          break; // Try next provider
        }

        if (response.status === 429) {
          const backoff = Math.pow(2, attempt + 1) * 5000;
          console.warn(`${provider.name} rate limited (attempt ${attempt + 1}), waiting ${backoff / 1000}s`);
          await response.text();
          if (attempt < MAX_RETRIES) { await delay(backoff); continue; }
          break; // Try next provider
        }

        if (!response.ok) {
          console.error(`${provider.name} error: ${response.status}`);
          await response.text();
          break; // Try next provider
        }

        const data = await response.json();
        return {
          content: data.choices[0].message.content.trim(),
          provider: provider.name,
        };
      } catch (err) {
        console.error(`${provider.name} fetch error:`, err);
        break; // Try next provider
      }
    }
  }
  return null; // All providers failed
}

interface ArticleInput { idx: number; title: string; content: string }
interface AIResult { idx: number; summary: string; urgency_score: number }

async function batchSummarize(articles: ArticleInput[]): Promise<Map<number, AIResult>> {
  const results = new Map<number, AIResult>();
  if (articles.length === 0) return results;

  const providers = getAllAIProviders();
  if (providers.length === 0) return results;

  const input = articles.map(a =>
    `[${a.idx}] JUDUL: ${a.title}\nKONTEN: ${a.content.slice(0, 800)}`
  ).join("\n---\n");

  const prompt = `Kamu adalah EDITOR KEPALA di Bloomberg versi Indonesia. Standar penulisanmu setara Bloomberg Terminal headlines dan The New Yorker dalam kepadatan informasi.

STANDAR JUDUL (KRITIS — baca contoh koreksi ini):
- SALAH: "Meta Jalin Kesepakatan Chip AI dengan AMD Setelah Komitmen Juta GPU Nvidia" → "Juta" ambigu, tata bahasa rancu
  BENAR: "Meta Tandatangani Kontrak Chip AI dengan AMD, Lepas Ketergantungan dari Jutaan GPU Nvidia"
- SALAH: "Keuangan Syariah Kompetitif, UMKM Permudah NIB" → subjek-predikat terbalik, membingungkan
  BENAR: "NIB UMKM Dipermudah, Dorong Daya Saing Keuangan Syariah"
- SALAH: "Bitcoin Mengalami Perkembangan Terbaru" → kosong, nol informasi
  BENAR: "Bitcoin Tembus $95.000 Didorong Arus Masuk ETF Senilai $2,1 Miliar"

PRINSIP EDITORIAL BLOOMBERG:
1. JUDUL: Subjek-predikat-objek harus JELAS. Tidak boleh ambigu siapa melakukan apa. Angka wajib ada jika tersedia. Maksimal 90 karakter.
2. RINGKASAN: Tulis seperti lead paragraph Bloomberg — padat, presisi, setiap kata bermakna. Tidak ada kata mubazir.
3. Setiap poin harus mengandung: SIAPA + MELAKUKAN APA + ANGKA/DATA + DAMPAK/KONTEKS
4. Hindari: kata "mengalami", "terkait", "sejumlah", "beberapa", "perkembangan" — ini kata kosong.
5. Gunakan kata kerja aktif dan spesifik: "melonjak", "anjlok", "memangkas", "menetapkan", bukan "mengalami kenaikan".

Evaluasi ${articles.length} berita berikut secara BATCH.

Untuk SETIAP berita, berikan:
1. SKOR URGENSI 1-10 (9-10: krisis/guncangan pasar, 7-8: kebijakan signifikan, 5-6: relevan tapi dampak terbatas, 1-4: rutin)
2. Ringkasan TEPAT 3 poin. Setiap poin:
   - Fakta utama dulu (angka, nama, keputusan)
   - Lalu konteks dampak dalam 1-2 kalimat
   - DILARANG menyertakan nama sumber dalam kurung — sumber sudah ditampilkan terpisah di UI

Format output HARUS berupa JSON array TANPA teks lain:
[{"idx":0,"score":7,"summary":"• Poin 1 (Sumber)\\n• Poin 2 (Sumber)\\n• Poin 3 (Sumber)"},...]

Berita:
${input}`;

  const aiResult = await callAIWithFallback(
    providers,
    [{ role: "user", content: prompt }],
    300 * articles.length
  );

  if (!aiResult) return results;

  console.log(`Batch summarize succeeded via ${aiResult.provider}`);
  const clean = aiResult.content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

  try {
    const parsed: Array<{ idx: number; score: number; summary: string }> = JSON.parse(clean);
    for (const item of parsed) {
      results.set(item.idx, {
        idx: item.idx,
        summary: item.summary,
        urgency_score: Math.min(10, Math.max(1, item.score || 5)),
      });
    }
  } catch {
    console.error("Failed to parse batch AI response");
  }
  return results;
}

async function fetchAndParseRSS(feedUrl: string, source: string): Promise<Array<{title: string; link: string; description: string; pubDate: string}>> {
  try {
    const resp = await fetch(feedUrl, {
      headers: { "User-Agent": "BeritaEkonomiAggregator/1.0" },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return [];
    const xml = await resp.text();

    const items: Array<{title: string; link: string; description: string; pubDate: string}> = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match;

    while ((match = itemRegex.exec(xml)) !== null) {
      const item = match[1];
      const title = item.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>|<title>(.*?)<\/title>/)?.[1] || item.match(/<title>(.*?)<\/title>/)?.[1] || "";
      const link = item.match(/<link>(.*?)<\/link>|<link href="(.*?)"/)?.[1] || "";
      const description = item.match(/<description><!\[CDATA\[(.*?)\]\]><\/description>|<description>(.*?)<\/description>/s)?.[1] || "";
      const pubDate = item.match(/<pubDate>(.*?)<\/pubDate>/)?.[1] || new Date().toISOString();

      if (title && link) {
        items.push({
          title: title.replace(/<[^>]*>/g, "").trim(),
          link: link.trim(),
          description: description.replace(/<[^>]*>/g, "").trim().slice(0, 1000),
          pubDate,
        });
      }
    }
    return items.slice(0, 5);
  } catch (e) {
    console.error(`Failed to fetch RSS from ${source}:`, e);
    return [];
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // --- Rate limiting ---
    const clientIP = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const now = new Date();
    const RATE_LIMIT_MS = 5 * 60 * 1000;

    const { data: limitData } = await supabase
      .from("rate_limit")
      .select("last_call, call_count")
      .eq("ip_address", clientIP)
      .single();

    if (limitData) {
      const timeSinceLastCall = now.getTime() - new Date(limitData.last_call).getTime();
      if (timeSinceLastCall < RATE_LIMIT_MS) {
        const retryAfter = Math.ceil((RATE_LIMIT_MS - timeSinceLastCall) / 1000);
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded.", retry_after_seconds: retryAfter }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(retryAfter) } }
        );
      }
    }

    await supabase.from("rate_limit").upsert({
      ip_address: clientIP,
      last_call: now.toISOString(),
      call_count: (limitData?.call_count || 0) + 1,
      updated_at: now.toISOString(),
    });

    const { data: existingNews } = await supabase
      .from("news")
      .select("original_url")
      .gte("published_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

    const existingUrls = new Set(existingNews?.map(n => n.original_url) || []);

    const newArticles: Array<{ title: string; link: string; description: string; pubDate: string; source: string; category: string }> = [];

    for (const feed of RSS_FEEDS) {
      const items = await fetchAndParseRSS(feed.url, feed.source);
      for (const item of items) {
        if (existingUrls.has(item.link)) continue;
        existingUrls.add(item.link);
        const category = detectCategory(item.title, item.description);
        newArticles.push({ ...item, source: feed.source, category });
      }
    }

    if (newArticles.length === 0) {
      return new Response(JSON.stringify({ success: true, inserted: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const BATCH_SIZE = 10;
    let inserted = 0;

    for (let batchStart = 0; batchStart < newArticles.length; batchStart += BATCH_SIZE) {
      const batch = newArticles.slice(batchStart, batchStart + BATCH_SIZE);
      const aiInput: ArticleInput[] = batch.map((a, i) => ({
        idx: i,
        title: a.title,
        content: a.description,
      }));

      const aiResults = await batchSummarize(aiInput);

      for (let i = 0; i < batch.length; i++) {
        const article = batch[i];
        const aiResult = aiResults.get(i);
        const pubDate = new Date(article.pubDate);

        const { error } = await supabase.from("news").insert({
          title: article.title,
          summary: aiResult?.summary || null,
          urgency_score: aiResult?.urgency_score || null,
          original_url: article.link,
          source: article.source,
          category: article.category,
          published_at: isNaN(pubDate.getTime()) ? new Date().toISOString() : pubDate.toISOString(),
          raw_content: article.description,
        });

        if (!error) inserted++;
      }

      if (batchStart + BATCH_SIZE < newArticles.length) {
        await delay(8000);
      }
    }

    return new Response(JSON.stringify({ success: true, inserted }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("fetch-news error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
