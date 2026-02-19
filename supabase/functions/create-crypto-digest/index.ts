import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Ambil artikel kripto yang belum di-digest dalam 10 menit terakhir
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: articles, error } = await supabase
      .from("news")
      .select("*")
      .eq("is_digest", false)
      .eq("is_crypto", true)
      .is("digested_at", null)
      .gte("created_at", since)
      .order("created_at", { ascending: true });

    if (error) throw error;

    if (!articles || articles.length < 2) {
      return new Response(JSON.stringify({ success: true, message: "Not enough crypto articles for digest", count: articles?.length ?? 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const articlesContext = articles.map((a, i) =>
      `[${i + 1}] ${a.source}: ${a.title}\n${a.summary?.slice(0, 250) || ""}`
    ).join("\n\n");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const prompt = `Kamu adalah analis kripto. Berikut adalah ${articles.length} berita kripto yang terbit dalam 10 menit terakhir dari berbagai sumber internasional (sudah diterjemahkan ke Bahasa Indonesia):

${articlesContext}

Buat ringkasan "Kilasan Kripto 5 Menit" yang menggabungkan semua berita ini menjadi:
1. Judul ringkas yang mencerminkan isi keseluruhan (maks 80 karakter), tanpa tanda kutip
2. Poin-poin ringkasan (satu poin per berita, fokus pada pergerakan harga, regulasi, dan dampak pasar kripto)

Format output HARUS PERSIS seperti ini (langsung judul lalu poin-poin, tanpa kalimat pengantar apapun):
JUDUL: [judul ringkasan di sini]
• [Poin berita ringkas (Nama Sumber)]
• [Poin dari berita 2 dengan nama sumber (Nama Sumber)]
• [dst...]

Tulis nama sumber dalam tanda kurung di akhir setiap poin, contoh: (CoinDesk), (CoinTelegraph), (Decrypt). Gunakan bahasa Indonesia profesional. Pertahankan nama koin dan istilah teknis (BTC, ETH, DeFi, dll). Setiap poin maksimal 2 kalimat. Tidak perlu kata "sumber" sebelum nama sumber.`;

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 800,
      }),
    });

    if (!aiResponse.ok) {
      const err = await aiResponse.text();
      throw new Error(`AI error ${aiResponse.status}: ${err}`);
    }

    const aiData = await aiResponse.json();
    const aiText = aiData.choices[0].message.content.trim();

    const titleMatch = aiText.match(/JUDUL:\s*(.+)/);
    const digestTitle = titleMatch ? titleMatch[1].trim() : `Kilasan ${articles.length} Berita Kripto`;
    const digestSummary = aiText.replace(/JUDUL:.*\n?/, "").trim();

    const uniqueSources = [...new Set(articles.map(a => a.source))].join(", ");

    // Insert crypto digest — is_digest=true, is_crypto=true
    const { error: insertError } = await supabase.from("news").insert({
      title: digestTitle,
      summary: digestSummary,
      original_url: `https://crypto-digest-${Date.now()}`,
      source: `Kilasan Kripto · ${uniqueSources}`,
      category: "Kripto",
      published_at: new Date().toISOString(),
      is_digest: true,
      is_crypto: true,
      source_count: articles.length,
      raw_content: articlesContext,
    });

    if (insertError) throw insertError;

    // Tandai artikel kripto sebagai sudah di-digest
    const articleIds = articles.map(a => a.id);
    await supabase
      .from("news")
      .update({ digested_at: new Date().toISOString() })
      .in("id", articleIds);

    // Kirim digest kripto ke Telegram (fire-and-forget)
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    fetch(`${supabaseUrl}/functions/v1/send-to-telegram`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseAnonKey}` },
      body: JSON.stringify({ title: digestTitle, summary: digestSummary }),
    }).catch((err) => console.error("Failed to send crypto digest to Telegram:", err));

    return new Response(JSON.stringify({ success: true, digest_created: true, articles_grouped: articles.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("create-crypto-digest error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
