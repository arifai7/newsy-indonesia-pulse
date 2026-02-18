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

    // Ambil artikel Ekonomi RI non-digest yang belum digabungkan dalam 5 menit terakhir
    const since = new Date(Date.now() - 6 * 60 * 1000).toISOString(); // 6 menit buffer
    const { data: articles, error } = await supabase
      .from("news")
      .select("*")
      .eq("is_digest", false)
      .eq("is_crypto", false)
      .is("digested_at", null)
      .gte("created_at", since)
      .order("created_at", { ascending: true });

    if (error) throw error;

    // Perlu minimal 2 artikel untuk membuat digest
    if (!articles || articles.length < 2) {
      return new Response(JSON.stringify({ success: true, message: "Not enough articles for digest", count: articles?.length ?? 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Susun konteks berita untuk AI
    const articlesContext = articles.map((a, i) =>
      `[${i + 1}] ${a.source}: ${a.title}\n${a.summary || a.raw_content?.slice(0, 300) || ""}`
    ).join("\n\n");

    // Tentukan kategori yang paling dominan
    const categoryCounts: Record<string, number> = {};
    articles.forEach(a => { categoryCounts[a.category] = (categoryCounts[a.category] || 0) + 1; });
    const dominantCategory = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0][0];

    // Panggil AI untuk membuat ringkasan digest
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const prompt = `Kamu adalah editor berita ekonomi Indonesia. Berikut adalah ${articles.length} berita ekonomi yang terbit dalam 5 menit terakhir dari berbagai sumber:

${articlesContext}

Buat ringkasan "Kilasan 5 Menit" yang menggabungkan semua berita ini menjadi:
1. Judul ringkas yang mencerminkan isi keseluruhan (maks 80 karakter), tanpa tanda kutip
2. Poin-poin ringkasan (satu poin per berita, fokus pada data konkret, angka, dan dampak pasar)

Format output HARUS PERSIS seperti ini:
JUDUL: [judul ringkasan di sini]
• [Poin dari berita 1 dengan sumber: (Nama Sumber)]
• [Poin dari berita 2 dengan sumber: (Nama Sumber)]
• [dst...]

Gunakan bahasa Indonesia profesional. Setiap poin maksimal 2 kalimat.`;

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

    // Parse judul dan summary dari output AI
    const titleMatch = aiText.match(/JUDUL:\s*(.+)/);
    const digestTitle = titleMatch ? titleMatch[1].trim() : `Kilasan ${articles.length} Berita Ekonomi`;
    const digestSummary = aiText.replace(/JUDUL:.*\n?/, "").trim();

    // Daftar sumber unik
    const uniqueSources = [...new Set(articles.map(a => a.source))].join(", ");

    // Insert digest ke tabel news
    const { error: insertError } = await supabase.from("news").insert({
      title: digestTitle,
      summary: digestSummary,
      original_url: `https://digest-${Date.now()}`,
      source: `Kilasan · ${uniqueSources}`,
      category: dominantCategory,
      published_at: new Date().toISOString(),
      is_digest: true,
      source_count: articles.length,
      raw_content: articlesContext,
    });

    if (insertError) throw insertError;

    // Tandai artikel sebagai sudah di-digest
    const articleIds = articles.map(a => a.id);
    await supabase
      .from("news")
      .update({ digested_at: new Date().toISOString() })
      .in("id", articleIds);

    // Kirim digest ke Telegram (fire-and-forget, tidak blokir response)
    const timeStr = new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    });

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    fetch(`${supabaseUrl}/functions/v1/send-to-telegram`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${supabaseAnonKey}`,
      },
      body: JSON.stringify({
        title: digestTitle,
        summary: digestSummary,
        time: timeStr,
      }),
    }).catch((err) => console.error("Failed to send to Telegram:", err));

    return new Response(JSON.stringify({ success: true, digest_created: true, articles_grouped: articles.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("create-digest error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
