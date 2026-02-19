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

function parseRSS(xml: string, sourceName: string): { title: string; url: string; description: string; pubDate: string }[] {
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

  return items.slice(0, 10); // max 10 per source
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    // Ambil URL yang sudah ada agar tidak duplikat
    const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const { data: existingNews } = await supabase
      .from("news")
      .select("original_url")
      .eq("is_crypto", true)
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
        const items = parseRSS(xml, rssSource.source);
        const newItems = items.filter(item => !existingUrls.has(item.url));

        if (newItems.length === 0) continue;

        // Terjemahkan judul dan buat 3 bullet poin ringkasan via AI
        for (const item of newItems) {
          try {
            const prompt = `Kamu adalah analis kripto berbahasa Indonesia. Proses berita kripto berikut:

JUDUL: ${item.title}
DESKRIPSI: ${item.description || "(tidak ada)"}

Tugas kamu:
1. Terjemahkan JUDUL ke Bahasa Indonesia yang natural dan profesional. Pertahankan nama koin, angka, dan istilah teknis kripto (BTC, ETH, DeFi, NFT, dll) dalam bentuk aslinya.
2. Tentukan SATU kategori yang paling tepat dari pilihan berikut: Bitcoin, Ethereum, Altcoin, DeFi, NFT, Regulasi Kripto, Pasar, Mining. Pilih berdasarkan topik utama berita.
3. Buat 3 poin ringkasan dalam Bahasa Indonesia profesional. Fokus pada: angka/data konkret, pergerakan harga, kebijakan, atau dampak pasar kripto.

Format output HARUS PERSIS seperti ini (tanpa teks lain):
JUDUL_ID: [judul dalam bahasa indonesia]
KATEGORI: [satu kata kategori dari pilihan di atas]
• [Poin pertama]
• [Poin kedua]
• [Poin ketiga]`;

            const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${LOVABLE_API_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                model: "google/gemini-2.5-flash-lite",
                messages: [{ role: "user", content: prompt }],
                max_tokens: 500,
              }),
            });

            if (!aiRes.ok) {
              console.error(`AI translation failed for: ${item.title}`);
              continue;
            }

            const aiData = await aiRes.json();
            const aiText = aiData.choices[0].message.content.trim();

            const titleIdMatch = aiText.match(/JUDUL_ID:\s*(.+)/);
            const titleId = titleIdMatch ? titleIdMatch[1].trim() : item.title;

            const categoryMatch = aiText.match(/KATEGORI:\s*(.+)/);
            const validCategories = ["Bitcoin", "Ethereum", "Altcoin", "DeFi", "NFT", "Regulasi Kripto", "Pasar", "Mining"];
            const rawCategory = categoryMatch ? categoryMatch[1].trim() : "Kripto";
            const category = validCategories.includes(rawCategory) ? rawCategory : "Kripto";

            // Extract bullet points as summary
            const bulletLines = aiText.split("\n").filter((l: string) => l.trim().startsWith("•")).join("\n");
            const descId = bulletLines || item.description.slice(0, 300);

            const pubDate = new Date(item.pubDate);
            const publishedAt = isNaN(pubDate.getTime()) ? new Date().toISOString() : pubDate.toISOString();

            const { error: insertError } = await supabase.from("news").upsert({
              title: titleId,
              summary: descId,
              original_url: item.url,
              source: rssSource.source,
              category: category,
              published_at: publishedAt,
              is_digest: false,
              is_crypto: true,
              raw_content: item.description,
            }, { onConflict: "original_url", ignoreDuplicates: true });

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
    console.error("fetch-crypto-news error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
