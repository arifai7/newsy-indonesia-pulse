import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const RSS_SOURCES = [
  { url: "https://feeds.bloomberg.com/markets/news.rss", source: "Bloomberg" },
  { url: "https://feeds.bloomberg.com/economics/news.rss", source: "Bloomberg" },
  { url: "https://feeds.a.dj.com/rss/RSSMarketsMain.xml", source: "WSJ" },
  { url: "https://feeds.a.dj.com/rss/WSJcomUSBusiness.xml", source: "WSJ" },
  { url: "https://feeds.a.dj.com/rss/RSSWorldNews.xml", source: "WSJ" },
  { url: "https://www.ft.com/rss/home", source: "Financial Times" },
  { url: "https://www.cnbc.com/id/100003114/device/rss/rss.html", source: "CNBC" },
  { url: "https://www.cnbc.com/id/10000664/device/rss/rss.html", source: "CNBC" },
  { url: "https://www.reutersagency.com/feed/?best-topics=business-finance", source: "Reuters" },
  { url: "https://www.reutersagency.com/feed/?best-topics=tech", source: "Reuters" },
];

const GLOBAL_CATEGORY_KEYWORDS: Record<string, string[]> = {
  "Ekonomi AS": ["federal reserve", "fed rate", "us economy", "us gdp", "us inflation", "treasury yield", "american economy", "united states economy", "wall street", "s&p 500", "nasdaq", "dow jones", "us jobs", "nonfarm payroll"],
  "China": ["china", "chinese economy", "beijing", "xi jinping", "yuan", "pboc", "hong kong", "shenzhen", "shanghai composite"],
  "Eropa": ["european central bank", "ecb", "euro zone", "eurozone", "germany gdp", "france economy", "uk economy", "bank of england", "boe", "brexit"],
  "Ekonomi Global": ["imf", "world bank", "trade war", "tariff", "geopolitical", "g7", "g20", "global trade", "global growth", "world economy"],
  "Energi": ["oil price", "crude oil", "opec", "petroleum", "brent crude", "wti crude", "natural gas price", "energy market"],
  "Komoditas": ["gold price", "copper price", "commodities market", "metals", "iron ore", "wheat price", "agricultural"],
  "Pasar Global": ["stock market", "equities", "market rally", "market selloff", "bull market", "bear market", "volatility", "risk-off", "risk-on"],
};

function detectGlobalCategory(title: string, description: string): string {
  const text = (title + " " + description).toLowerCase();
  for (const [category, keywords] of Object.entries(GLOBAL_CATEGORY_KEYWORDS)) {
    if (keywords.some(kw => text.includes(kw))) {
      return category;
    }
  }
  return "Global";
}

function parseRSS(xml: string): { title: string; url: string; description: string; pubDate: string }[] {
  const items: { title: string; url: string; description: string; pubDate: string }[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let match;

  while ((match = itemRegex.exec(xml)) !== null) {
    const item = match[1];
    const titleMatch = item.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/);
    const linkMatch = item.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/) ||
                      item.match(/<guid[^>]*isPermaLink="true"[^>]*>([\s\S]*?)<\/guid>/);
    const descMatch = item.match(/<description[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/);
    const dateMatch = item.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/);

    if (titleMatch && linkMatch) {
      const desc = descMatch ? descMatch[1].replace(/<[^>]+>/g, "").trim().slice(0, 500) : "";
      const url = linkMatch[1].trim();
      if (url && url.startsWith("http")) {
        items.push({
          title: titleMatch[1].trim().replace(/<[^>]+>/g, ""),
          url,
          description: desc,
          pubDate: dateMatch ? dateMatch[1].trim() : new Date().toISOString(),
        });
      }
    }
  }
  return items.slice(0, 8);
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function simpleTranslate(text: string): Promise<string> {
  try {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 500))}&langpair=en|id`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return text;
    const data = await res.json();
    const translated = data?.responseData?.translatedText;
    if (translated && !translated.includes("MYMEMORY WARNING")) return translated;
    return text;
  } catch {
    return text;
  }
}

interface AIProvider { url: string; headers: Record<string, string>; model: string; name: string }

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

async function callAIWithFallback(
  providers: AIProvider[],
  messages: Array<{ role: string; content: string }>,
  maxTokens: number
): Promise<{ content: string; provider: string } | null> {
  for (const provider of providers) {
    const MAX_RETRIES = provider.name === "Gemini" ? 1 : 0;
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
          break;
        }

        if (response.status === 429) {
          const backoff = Math.pow(2, attempt + 1) * 2000;
          console.warn(`${provider.name} rate limited (attempt ${attempt + 1}), waiting ${backoff / 1000}s`);
          await response.text();
          if (attempt < MAX_RETRIES) { await delay(backoff); continue; }
          break;
        }

        if (!response.ok) {
          console.error(`${provider.name} error: ${response.status}`);
          await response.text();
          break;
        }

        const data = await response.json();
        return {
          content: data.choices[0].message.content.trim(),
          provider: provider.name,
        };
      } catch (err) {
        console.error(`${provider.name} fetch error:`, err);
        break;
      }
    }
  }
  return null;
}

interface GlobalArticle { title: string; url: string; description: string; pubDate: string; source: string; category: string }

async function batchTranslateGlobal(
  articles: GlobalArticle[]
): Promise<Map<number, { titleId: string; summary: string }>> {
  const results = new Map<number, { titleId: string; summary: string }>();
  if (articles.length === 0) return results;

  const providers = getAllAIProviders();
  if (providers.length === 0) return results;

  const input = articles.map((a, i) =>
    `[${i}] TITLE: ${a.title}\nDESC: ${a.description.slice(0, 400)}`
  ).join("\n---\n");

  const prompt = `Kamu adalah EDITOR KEPALA Bloomberg/Reuters versi Indonesia. Standar penulisanmu setara Bloomberg Terminal headlines.

STANDAR JUDUL (KRITIS — pelajari contoh koreksi ini):
- SALAH: "The Fed Mengambil Langkah Baru" → generik, kata "mengambil langkah" kosong
  BENAR: "The Fed Tahan Suku Bunga di 5,5%, Beri Sinyal Pemangkasan Mulai Q3 2025"
- SALAH: "Pasar Saham Global Bergejolak" → tidak informatif
  BENAR: "S&P 500 Anjlok 2,3% Dipicu Data Inflasi AS di Atas Ekspektasi 3,5%"
- Judul wajib: subjek jelas + kata kerja aktif spesifik + angka + konteks

PRINSIP EDITORIAL BLOOMBERG:
1. JUDUL: Angka wajib jika ada. Subjek-predikat tidak boleh ambigu. Maks 90 karakter.
2. Kata DILARANG: "mengalami", "terkait", "sejumlah", "beberapa", "perkembangan", "langkah".
3. Kata kerja WAJIB spesifik: "memangkas", "menaikkan", "melonjak", "anjlok", "menetapkan", bukan "mengalami perubahan".
4. Pertahankan nama asli: S&P 500, Nasdaq, Nikkei 225, FTSE 100, Fed, ECB, BoJ.
5. Setiap poin ringkasan = FAKTA + ANGKA + DAMPAK terhadap pasar global dan/atau Indonesia.

Proses ${articles.length} berita ekonomi internasional berikut secara BATCH.

Untuk SETIAP berita:
1. Terjemahkan judul ke Bahasa Indonesia yang INFORMATIF dan PRESISI.
2. TEPAT 3 poin ringkasan. Setiap poin: fakta + angka + dampak, 1-2 kalimat.

Format output JSON array TANPA teks lain:
[{"idx":0,"title":"judul indo","summary":"• Poin 1\\n• Poin 2\\n• Poin 3"},...]

Berita:
${input}`;

  const aiResult = await callAIWithFallback(
    providers,
    [{ role: "user", content: prompt }],
    300 * articles.length
  );

  if (!aiResult) return results;

  console.log(`Global batch succeeded via ${aiResult.provider}`);
  const clean = aiResult.content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

  try {
    const parsed: Array<{ idx: number; title: string; summary: string }> = JSON.parse(clean);
    for (const item of parsed) {
      results.set(item.idx, {
        titleId: item.title,
        summary: item.summary,
      });
    }
  } catch {
    console.error("Failed to parse global batch AI response");
  }
  return results;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: existingNews } = await supabase
      .from("news")
      .select("original_url")
      .eq("is_global", true)
      .gte("created_at", since);

    const existingUrls = new Set((existingNews || []).map(n => n.original_url));
    const newArticles: GlobalArticle[] = [];

    for (const rssSource of RSS_SOURCES) {
      try {
        const rssRes = await fetch(rssSource.url, {
          headers: { "User-Agent": "Mozilla/5.0 (compatible; NewsBot/1.0)" },
          signal: AbortSignal.timeout(8000),
        });
        if (!rssRes.ok) continue;

        const xml = await rssRes.text();
        const items = parseRSS(xml);

        for (const item of items) {
          if (existingUrls.has(item.url)) continue;
          existingUrls.add(item.url);
          const category = detectGlobalCategory(item.title, item.description);
          newArticles.push({ ...item, source: rssSource.source, category });
        }
      } catch (sourceErr) {
        console.error(`Error fetching ${rssSource.source}:`, sourceErr);
      }
    }

    if (newArticles.length === 0) {
      return new Response(JSON.stringify({ success: true, inserted: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const BATCH_SIZE = 15;
    let totalInserted = 0;

    for (let batchStart = 0; batchStart < newArticles.length; batchStart += BATCH_SIZE) {
      const batch = newArticles.slice(batchStart, batchStart + BATCH_SIZE);
      const aiResults = await batchTranslateGlobal(batch);

      for (let i = 0; i < batch.length; i++) {
        const article = batch[i];
        const aiResult = aiResults.get(i);

        let titleId = aiResult?.titleId || null;
        let summary = aiResult?.summary || null;

        if (!titleId) titleId = await simpleTranslate(article.title);
        if (!summary) summary = await simpleTranslate(article.description.slice(0, 300));

        const pubDate = new Date(article.pubDate);
        const publishedAt = isNaN(pubDate.getTime()) ? new Date().toISOString() : pubDate.toISOString();

        const { error: insertError } = await supabase.from("news").upsert({
          title: titleId,
          summary,
          original_url: article.url,
          source: article.source,
          category: article.category,
          published_at: publishedAt,
          is_digest: false,
          is_crypto: false,
          is_global: true,
          raw_content: article.description,
        } as Record<string, unknown>, { onConflict: "original_url", ignoreDuplicates: true });

        if (!insertError) totalInserted++;
      }

      if (batchStart + BATCH_SIZE < newArticles.length) {
        await delay(8000);
      }
    }

    return new Response(JSON.stringify({ success: true, inserted: totalInserted }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (e) {
    console.error("fetch-global-news error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
