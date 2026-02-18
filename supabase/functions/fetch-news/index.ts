import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const RSS_FEEDS = [
  // CNBC Indonesia
  { url: "https://www.cnbcindonesia.com/rss", source: "CNBC Indonesia" },
  { url: "https://www.cnbcindonesia.com/market/rss", source: "CNBC Indonesia" },
  // Detik Finance
  { url: "https://finance.detik.com/rss", source: "Detik Finance" },
  // Bisnis.com
  { url: "https://www.bisnis.com/rss", source: "Bisnis.com" },
  { url: "https://finansial.bisnis.com/rss", source: "Bisnis.com" },
  // Katadata
  { url: "https://katadata.co.id/rss", source: "Katadata" },
  // Kontan
  { url: "https://rss.kontan.co.id/news/finansial", source: "Kontan" },
  { url: "https://rss.kontan.co.id/news/investasi", source: "Kontan" },
  // Bloomberg Technoz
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

async function summarizeWithAI(title: string, content: string): Promise<string> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

  const prompt = `Berikut adalah berita ekonomi Indonesia:

Judul: ${title}
Konten: ${content.slice(0, 2000)}

Ringkas berita ini menjadi 3 poin singkat (bullet points) dalam bahasa Indonesia profesional. Fokus pada: angka/data konkret, perubahan kebijakan, dan dampak pasar. Format output HARUS persis seperti ini (mulai langsung dari bullet):
• [Poin pertama]
• [Poin kedua]
• [Poin ketiga]`;

  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-3-flash-preview",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 400,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`AI error ${response.status}: ${err}`);
  }

  const data = await response.json();
  return data.choices[0].message.content.trim();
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
    return items.slice(0, 5); // max 5 articles per source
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

    // --- Rate limiting: max 1 call per 5 minutes per IP ---
    const clientIP = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const now = new Date();
    const RATE_LIMIT_MS = 5 * 60 * 1000; // 5 minutes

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
          JSON.stringify({ error: "Rate limit exceeded. Please try again later.", retry_after_seconds: retryAfter }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(retryAfter) } }
        );
      }
    }

    // Update rate limit record
    await supabase.from("rate_limit").upsert({
      ip_address: clientIP,
      last_call: now.toISOString(),
      call_count: (limitData?.call_count || 0) + 1,
      updated_at: now.toISOString(),
    });

    // Get existing URLs to avoid duplicates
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
          const summary = await summarizeWithAI(item.title, item.description);
          const pubDate = new Date(item.pubDate);

          const { error } = await supabase.from("news").insert({
            title: item.title,
            summary,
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
