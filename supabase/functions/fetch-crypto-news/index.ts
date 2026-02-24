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

  const prompt = `Kamu adalah EDITOR SENIOR di media kripto terkemuka, setara dengan editor CoinDesk atau The Block versi Indonesia.

PRINSIP EDITORIAL:
- Judul terjemahan harus INFORMATIF dan JELAS, bukan terjemahan literal. Pembaca harus langsung paham inti berita dari judul saja.
- Contoh BURUK: "Bitcoin Mengalami Perkembangan Terbaru" → terlalu generik
- Contoh BAGUS: "Bitcoin Tembus $95.000, Dipicu Arus Masuk ETF Senilai $2,1 Miliar" → spesifik, ada angka
- Setiap poin ringkasan harus mengandung FAKTA KONKRET (harga, persentase, nama proyek/tokoh, keputusan regulasi)
- Pertahankan istilah teknis: BTC, ETH, DeFi, NFT, staking, halving, TVL, dll.

Proses ${articles.length} berita kripto berikut secara BATCH.

Untuk SETIAP berita:
1. Terjemahkan judul ke Bahasa Indonesia yang INFORMATIF dan PADAT (bukan terjemahan kata per kata).
2. Tentukan 1 kategori: Bitcoin, Ethereum, Altcoin, DeFi, NFT, Regulasi Kripto, Pasar, Mining.
3. Buat TEPAT 3 poin ringkasan. Setiap poin harus:
   - Mengandung data konkret (harga, volume, persentase perubahan)
   - Menjelaskan DAMPAK atau KONTEKS (kenapa ini penting bagi pasar)
   - Panjang 1-2 kalimat padat

Format output HARUS berupa JSON array TANPA teks lain:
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
