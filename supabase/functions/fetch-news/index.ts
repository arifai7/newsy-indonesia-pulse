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
const AI_DELAY_MS = 3000;

function getAIConfig(): { url: string; headers: Record<string, string>; model: string } | null {
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  if (lovableKey) {
    return {
      url: "https://ai.gateway.lovable.dev/v1/chat/completions",
      headers: { Authorization: `Bearer ${lovableKey}`, "Content-Type": "application/json" },
      model: "google/gemini-2.5-flash-lite",
    };
  }
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (geminiKey) {
    return {
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      headers: { Authorization: `Bearer ${geminiKey}`, "Content-Type": "application/json" },
      model: "gemini-2.5-flash-lite",
    };
  }
  return null;
}

async function summarizeWithAI(title: string, content: string): Promise<{ summary: string; urgency_score: number } | null> {
  const ai = getAIConfig();
  if (!ai) return null;

  const prompt = `Kamu adalah analis ekonomi Indonesia. Evaluasi berita berikut:

Judul: ${title}
Konten: ${content.slice(0, 2000)}

Tugas kamu:
1. Beri SKOR URGENSI 1-10 berdasarkan dampak nyata pada pasar/investor/masyarakat Indonesia:
   - 9-10: Krisis, perubahan kebijakan besar, guncangan pasar ekstrem
   - 7-8: Berita signifikan dengan dampak jelas
   - 5-6: Berita relevan tapi dampak terbatas
   - 1-4: Berita ringan, opini, atau update rutin

2. Ringkas menjadi 3 poin singkat dalam bahasa Indonesia profesional. Fokus pada: angka/data konkret, perubahan kebijakan, dampak pasar.

Format output HARUS PERSIS seperti ini (tanpa teks lain):
SKOR:[angka]
• [Poin pertama]
• [Poin kedua]
• [Poin ketiga]`;

  const MAX_RETRIES = 3;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(ai.url, {
        method: "POST",
        headers: ai.headers,
        body: JSON.stringify({
          model: ai.model,
          messages: [{ role: "user", content: prompt }],
          max_tokens: 450,
        }),
      });

      if (response.status === 429) {
        const backoff = Math.pow(2, attempt + 1) * 3000;
        console.warn(`AI rate limited (attempt ${attempt + 1}/${MAX_RETRIES + 1}) for: ${title}, waiting ${backoff / 1000}s`);
        await response.text();
        if (attempt < MAX_RETRIES) { await delay(backoff); continue; }
        return null;
      }

      if (!response.ok) {
        console.error(`AI error ${response.status} for: ${title}`);
        await response.text();
        return null;
      }

      const data = await response.json();
      const raw = data.choices[0].message.content.trim();

    const lines = raw.split("\n");
    const scoreLine = lines[0] || "";
    const scoreMatch = scoreLine.match(/SKOR[:\s]*(\d+)/i);
    const urgency_score = scoreMatch ? Math.min(10, Math.max(1, parseInt(scoreMatch[1]))) : 5;
    const summary = lines.slice(1).join("\n").trim();

      return { summary, urgency_score };
    } catch (err) {
      console.error(`AI error for: ${title}`, err);
      return null;
    }
  }
  return null;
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
    let inserted = 0;

    for (const feed of RSS_FEEDS) {
      const items = await fetchAndParseRSS(feed.url, feed.source);

      for (const item of items) {
        if (existingUrls.has(item.link)) continue;

        try {
          const category = detectCategory(item.title, item.description);
          const pubDate = new Date(item.pubDate);

          // Delay antar request AI untuk menghindari rate limit (429)
          await delay(AI_DELAY_MS);
          const aiResult = await summarizeWithAI(item.title, item.description);

          const { error } = await supabase.from("news").insert({
            title: item.title,
            summary: aiResult?.summary || null,
            urgency_score: aiResult?.urgency_score || null,
            original_url: item.link,
            source: feed.source,
            category,
            published_at: isNaN(pubDate.getTime()) ? new Date().toISOString() : pubDate.toISOString(),
            raw_content: item.description,
          });

          if (!error) {
            existingUrls.add(item.link);
            inserted++;
          }
        } catch (e) {
          console.error("Error processing article:", e);
        }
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
