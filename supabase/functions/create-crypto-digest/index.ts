import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function getAIConfig(): { url: string; headers: Record<string, string>; model: string } | null {
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (geminiKey) {
    return {
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      headers: { Authorization: `Bearer ${geminiKey}`, "Content-Type": "application/json" },
      model: "gemini-2.5-flash-lite",
    };
  }
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  if (lovableKey) {
    return {
      url: "https://ai.gateway.lovable.dev/v1/chat/completions",
      headers: { Authorization: `Bearer ${lovableKey}`, "Content-Type": "application/json" },
      model: "google/gemini-2.5-flash-lite",
    };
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

    const prompt = `Kamu adalah analis kripto. Berikut adalah ${articles.length} berita kripto yang terbit dalam 10 menit terakhir:

${articlesContext}

Buat ringkasan "Kilasan Kripto 5 Menit" yang menggabungkan semua berita ini menjadi:
1. Judul ringkas (maks 80 karakter), tanpa tanda kutip
2. Poin-poin ringkasan (satu poin per berita, fokus pada pergerakan harga, regulasi, dan dampak pasar kripto)

Format output HARUS PERSIS seperti ini:
JUDUL: [judul ringkasan di sini]
• [Poin berita ringkas (Nama Sumber)]
• [dst...]

Gunakan bahasa Indonesia profesional. Pertahankan istilah teknis (BTC, ETH, DeFi, dll).`;

    let digestTitle = `Kilasan ${articles.length} Berita Kripto`;
    let digestSummary = articles.map(a => `• ${a.title} (${a.source})`).join("\n");

    // Coba AI, fallback ke daftar judul
    const ai = getAIConfig();
    if (ai) {
      try {
        const aiRes = await fetch(ai.url, {
          method: "POST",
          headers: ai.headers,
          body: JSON.stringify({
            model: ai.model,
            messages: [{ role: "user", content: prompt }],
            max_tokens: 800,
          }),
        });

        if (aiRes.ok) {
          const aiData = await aiRes.json();
          const aiText = aiData.choices[0].message.content.trim();
          const titleMatch = aiText.match(/JUDUL:\s*(.+)/);
          if (titleMatch) digestTitle = titleMatch[1].trim();
          digestSummary = aiText.replace(/JUDUL:.*\n?/, "").trim() || digestSummary;
        } else {
          console.error(`AI failed (${aiRes.status}) for crypto digest`);
        }
      } catch (aiErr) {
        console.error("AI crypto digest error:", aiErr);
      }
    }

    const uniqueSources = [...new Set(articles.map(a => a.source))].join(", ");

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

    const articleIds = articles.map(a => a.id);
    await supabase.from("news").update({ digested_at: new Date().toISOString() }).in("id", articleIds);

    // Telegram (fire-and-forget)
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
