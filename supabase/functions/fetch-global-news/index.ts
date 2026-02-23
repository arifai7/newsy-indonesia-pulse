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
  "Cina": ["china", "chinese economy", "beijing", "xi jinping", "yuan", "pboc", "hong kong", "shenzhen", "shanghai composite"],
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
const AI_DELAY_MS = 3000;

// Fallback terjemahan gratis tanpa AI (MyMemory API)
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

async function translateWithAI(title: string, description: string): Promise<{ titleId: string; summary: string } | null> {
  const ai = getAIConfig();
  if (!ai) return null;

  const prompt = `Kamu adalah analis ekonomi global berbahasa Indonesia. Proses berita ekonomi internasional berikut:

JUDUL: ${title}
DESKRIPSI: ${description || "(tidak ada)"}

Tugas kamu:
1. Terjemahkan JUDUL ke Bahasa Indonesia yang natural dan profesional. Pertahankan nama perusahaan, mata uang (USD, EUR, dll), angka, dan istilah keuangan dalam bentuk aslinya.
2. Buat 3 poin ringkasan dalam Bahasa Indonesia profesional. Fokus pada: angka/data konkret, pergerakan pasar, kebijakan ekonomi, atau dampak global.

Format output HARUS PERSIS seperti ini (tanpa teks lain):
JUDUL_ID: [judul dalam bahasa indonesia]
• [Poin pertama]
• [Poin kedua]
• [Poin ketiga]`;

  const MAX_RETRIES = 3;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const aiRes = await fetch(ai.url, {
        method: "POST",
        headers: ai.headers,
        body: JSON.stringify({
          model: ai.model,
          messages: [{ role: "user", content: prompt }],
          max_tokens: 450,
        }),
      });

      if (aiRes.status === 429) {
        const backoff = Math.pow(2, attempt + 1) * 3000;
        console.warn(`AI rate limited (attempt ${attempt + 1}/${MAX_RETRIES + 1}) for: ${title}, waiting ${backoff / 1000}s`);
        await aiRes.text();
        if (attempt < MAX_RETRIES) { await delay(backoff); continue; }
        return null;
      }

      if (!aiRes.ok) {
        console.error(`AI failed (${aiRes.status}) for: ${title}`);
        await aiRes.text();
        return null;
      }

      const aiData = await aiRes.json();
      const aiText = aiData.choices[0].message.content.trim();

    const titleIdMatch = aiText.match(/JUDUL_ID:\s*(.+)/);
    const bulletLines = aiText.split("\n").filter((l: string) => l.trim().startsWith("•")).join("\n");

      return {
        titleId: titleIdMatch ? titleIdMatch[1].trim() : title,
        summary: bulletLines || description.slice(0, 300),
      };
    } catch (err) {
      console.error(`AI error for: ${title}`, err);
      return null;
    }
  }
  return null;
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
    let totalInserted = 0;

    for (const rssSource of RSS_SOURCES) {
      try {
        const rssRes = await fetch(rssSource.url, {
          headers: { "User-Agent": "Mozilla/5.0 (compatible; NewsBot/1.0)" },
          signal: AbortSignal.timeout(8000),
        });

        if (!rssRes.ok) {
          console.error(`Failed to fetch ${rssSource.source}: ${rssRes.status}`);
          continue;
        }

        const xml = await rssRes.text();
        const items = parseRSS(xml);
        const newItems = items.filter(item => !existingUrls.has(item.url));
        if (newItems.length === 0) continue;

        for (const item of newItems) {
          try {
            const category = detectGlobalCategory(item.title, item.description);

            // Delay antar request AI untuk menghindari rate limit (429)
            await delay(AI_DELAY_MS);
            const aiResult = await translateWithAI(item.title, item.description);

            let titleId = aiResult?.titleId || null;
            let summary = aiResult?.summary || null;

            // Fallback: terjemahkan judul & deskripsi tanpa AI
            if (!titleId) {
              titleId = await simpleTranslate(item.title);
            }
            if (!summary) {
              summary = await simpleTranslate(item.description.slice(0, 300));
            }

            const pubDate = new Date(item.pubDate);
            const publishedAt = isNaN(pubDate.getTime()) ? new Date().toISOString() : pubDate.toISOString();

            const { error: insertError } = await supabase.from("news").upsert({
              title: titleId,
              summary,
              original_url: item.url,
              source: rssSource.source,
              category,
              published_at: publishedAt,
              is_digest: false,
              is_crypto: false,
              is_global: true,
              raw_content: item.description,
            } as Record<string, unknown>, { onConflict: "original_url", ignoreDuplicates: true });

            if (insertError) {
              console.error("Insert error:", insertError);
            } else if (!existingUrls.has(item.url)) {
              existingUrls.add(item.url);
              totalInserted++;
            }
          } catch (itemErr) {
            console.error(`Error processing item: ${item.title}`, itemErr);
          }
        }
      } catch (sourceErr) {
        console.error(`Error fetching ${rssSource.source}:`, sourceErr);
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
