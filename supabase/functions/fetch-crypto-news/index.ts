import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const RSS_SOURCES = [
  { url: "https://www.coindesk.com/arc/outboundfeeds/rss/", source: "CoinDesk" },
  { url: "https://cointelegraph.com/rss", source: "CoinTelegraph" },
  { url: "https://decrypt.co/feed", source: "Decrypt" },
  { url: "https://bitcoinmagazine.com/.rss/full/", source: "Bitcoin Magazine" },
  { url: "https://www.theblock.co/rss.xml", source: "The Block" },
];

// Twitter List — try RSSHub instances first, then Nitter instances as fallback
const TWITTER_LIST_ID = "1722950347243545035";

const FEED_URLS = [
  // RSSHub instances
  `https://rsshub.app/twitter/list/${TWITTER_LIST_ID}`,
  `https://hub.slarker.me/twitter/list/${TWITTER_LIST_ID}`,
  `https://rsshub.rssforever.com/twitter/list/${TWITTER_LIST_ID}`,
  `https://rss.injahow.cn/twitter/list/${TWITTER_LIST_ID}`,
  // Nitter instances (RSS format)
  `https://xcancel.com/i/lists/${TWITTER_LIST_ID}/rss`,
  `https://nitter.poast.org/i/lists/${TWITTER_LIST_ID}/rss`,
  `https://lightbrd.com/i/lists/${TWITTER_LIST_ID}/rss`,
];

async function fetchTwitterListRSS(): Promise<{ xml: string; source: string } | null> {
  for (const url of FEED_URLS) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) {
        console.warn(`X feed ${url} → ${res.status}`);
        await res.text();
        continue;
      }
      const xml = await res.text();
      if (!xml.includes("<item>") && !xml.includes("<entry>")) {
        console.warn(`X feed ${url} → empty`);
        continue;
      }
      console.log(`✅ Twitter List fetched via ${url}`);
      return { xml, source: url };
    } catch (err) {
      console.warn(`X feed ${url} → ${err instanceof Error ? err.message : "error"}`);
    }
  }
  console.warn("All Twitter List feed sources failed (non-critical)");
  return null;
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
      items.push({
        title: titleMatch[1].trim(),
        url: linkMatch[1].trim(),
        description: desc,
        pubDate: dateMatch ? dateMatch[1].trim() : new Date().toISOString(),
      });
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
  return providers;
}

async function callAIWithFallback(
  providers: AIProvider[],
  messages: Array<{ role: string; content: string }>,
  maxTokens: number
): Promise<{ content: string; provider: string } | null> {
  for (const provider of providers) {
    const MAX_RETRIES = provider.name === "Gemini" ? 2 : 0;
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
          const backoff = Math.pow(2, attempt + 1) * 5000;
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

interface CryptoArticle { title: string; url: string; description: string; pubDate: string; source: string }

async function batchTranslateCrypto(
  articles: CryptoArticle[]
): Promise<Map<number, { titleId: string; category: string; summary: string }>> {
  const results = new Map<number, { titleId: string; category: string; summary: string }>();
  if (articles.length === 0) return results;

  const providers = getAllAIProviders();
  if (providers.length === 0) return results;

  const input = articles.map((a, i) =>
    `[${i}] TITLE: ${a.title}\nDESC: ${a.description.slice(0, 400)}`
  ).join("\n---\n");

  const prompt = `Kamu adalah EDITOR KEPALA di CoinDesk/The Block versi Indonesia dengan standar penulisan Bloomberg Terminal.

STANDAR JUDUL (KRITIS):
- SALAH: "Bitcoin Mengalami Perkembangan" → nol informasi, kata "mengalami" dilarang
  BENAR: "Bitcoin Konsolidasi di $94.200, Volume Spot Turun 18% dalam 24 Jam"
- SALAH: "Regulasi Kripto Terbaru dari SEC" → generik, tidak jelas apa regulasinya
  BENAR: "SEC Tunda Keputusan ETF Solana hingga Oktober, Pasar Altcoin Tertekan"
- Judul harus: subjek jelas + kata kerja aktif + angka/data + konteks dampak

PRINSIP EDITORIAL BLOOMBERG:
1. JUDUL: Wajib ada angka (harga, persentase, volume). Subjek-predikat-objek tidak boleh ambigu. Maks 90 karakter.
2. Hindari kata kosong: "mengalami", "terkait", "sejumlah", "perkembangan terbaru".
3. Gunakan kata kerja spesifik: "melonjak 12%", "anjlok ke $X", "memangkas posisi", bukan "mengalami kenaikan".
4. Pertahankan istilah teknis: BTC, ETH, DeFi, NFT, TVL, staking, halving.
5. Setiap poin ringkasan = FAKTA + ANGKA + DAMPAK, ditulis seperti lead Bloomberg.

Proses ${articles.length} berita kripto berikut secara BATCH.

Untuk SETIAP berita:
1. Terjemahkan judul ke Bahasa Indonesia yang INFORMATIF dan PRESISI (bukan terjemahan literal).
2. Kategori: Bitcoin, Ethereum, Altcoin, DeFi, NFT, Regulasi Kripto, Pasar, Mining.
3. TEPAT 3 poin ringkasan. Setiap poin: fakta + angka + dampak, 1-2 kalimat.

Format output JSON array TANPA teks lain:
[{"idx":0,"title":"judul indo","cat":"Bitcoin","summary":"• Poin 1\\n• Poin 2\\n• Poin 3"},...]

Berita:
${input}`;

  const aiResult = await callAIWithFallback(
    providers,
    [{ role: "user", content: prompt }],
    350 * articles.length
  );

  if (!aiResult) return results;

  console.log(`Crypto batch succeeded via ${aiResult.provider}`);
  const clean = aiResult.content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

  try {
    const validCats = ["Bitcoin", "Ethereum", "Altcoin", "DeFi", "NFT", "Regulasi Kripto", "Pasar", "Mining"];
    const parsed: Array<{ idx: number; title: string; cat: string; summary: string }> = JSON.parse(clean);
    for (const item of parsed) {
      results.set(item.idx, {
        titleId: item.title,
        category: validCats.includes(item.cat) ? item.cat : "Pasar",
        summary: item.summary,
      });
    }
  } catch {
    console.error("Failed to parse crypto batch AI response");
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
      .eq("is_crypto", true)
      .gte("created_at", since);

    const existingUrls = new Set((existingNews || []).map(n => n.original_url));
    const newArticles: CryptoArticle[] = [];

    // 1) Standard RSS sources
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
          newArticles.push({ ...item, source: rssSource.source });
        }
      } catch (sourceErr) {
        console.error(`Error fetching ${rssSource.source}:`, sourceErr);
      }
    }

    // 2) Twitter List via RSSHub (with multi-instance fallback)
    try {
      const twitterResult = await fetchTwitterListRSS();
      if (twitterResult) {
        const items = parseRSS(twitterResult.xml);
        for (const item of items) {
          if (existingUrls.has(item.url)) continue;
          existingUrls.add(item.url);
          newArticles.push({ ...item, source: "X List" });
        }
      }
    } catch (err) {
      console.error("Twitter List fetch error:", err);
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
      const aiResults = await batchTranslateCrypto(batch);

      for (let i = 0; i < batch.length; i++) {
        const article = batch[i];
        const aiResult = aiResults.get(i);

        let titleId = aiResult?.titleId || null;
        const category = aiResult?.category || "Pasar";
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
          category,
          published_at: publishedAt,
          is_digest: false,
          is_crypto: true,
          raw_content: article.description,
        }, { onConflict: "original_url", ignoreDuplicates: true });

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
    console.error("fetch-crypto-news error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
