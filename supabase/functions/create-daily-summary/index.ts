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

    // Target: 2 hari yang lalu (hari penuh dalam zona WIB/UTC+7)
    const targetDate = new Date();
    targetDate.setUTCHours(targetDate.getUTCHours() - 7); // shift ke WIB
    targetDate.setDate(targetDate.getDate() - 2);
    const dateStr = targetDate.toISOString().split("T")[0]; // YYYY-MM-DD

    // Cek apakah sudah ada ringkasan untuk tanggal ini
    const { data: existing } = await supabase
      .from("daily_summaries")
      .select("id")
      .eq("summary_date", dateStr)
      .single();

    if (existing) {
      return new Response(JSON.stringify({ success: true, message: `Daily summary for ${dateStr} already exists` }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Ambil semua artikel dari tanggal tersebut
    const dayStart = `${dateStr}T00:00:00+07:00`;
    const dayEnd = `${dateStr}T23:59:59+07:00`;

    const { data: articles, error } = await supabase
      .from("news")
      .select("*")
      .gte("published_at", dayStart)
      .lte("published_at", dayEnd)
      .order("published_at", { ascending: true });

    if (error) throw error;

    const flashArticles = articles?.filter(a => !a.is_digest) || [];
    const digestArticles = articles?.filter(a => a.is_digest) || [];

    if (flashArticles.length === 0 && digestArticles.length === 0) {
      return new Response(JSON.stringify({ success: true, message: `No articles found for ${dateStr}` }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Hitung kategori dominan
    const categoryCounts: Record<string, number> = {};
    articles?.forEach(a => { categoryCounts[a.category] = (categoryCounts[a.category] || 0) + 1; });
    const topCategories = Object.entries(categoryCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([cat]) => cat);

    // Susun konteks untuk AI — gunakan summary dari digest, atau judul dari flash
    const digestContext = digestArticles.map((a, i) =>
      `[RANGKUMAN ${i + 1}] ${a.title}\n${a.summary?.slice(0, 400) || ""}`
    ).join("\n\n");

    const flashContext = flashArticles.slice(0, 30).map((a, i) =>
      `[BERITA ${i + 1}] ${a.source}: ${a.title}`
    ).join("\n");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const tanggalFormatted = new Date(dateStr).toLocaleDateString("id-ID", {
      weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta"
    });

    const prompt = `Kamu adalah editor berita ekonomi Indonesia. Berikut adalah rekap seluruh berita ekonomi yang terbit pada tanggal ${tanggalFormatted}:

RANGKUMAN-RANGKUMAN HARIAN:
${digestContext || "(tidak ada)"}

DAFTAR BERITA FLASH:
${flashContext || "(tidak ada)"}

Total: ${flashArticles.length} berita flash, ${digestArticles.length} rangkuman.
Kategori utama hari ini: ${topCategories.join(", ")}.

Tugas kamu:
1. Buat JUDUL ringkasan harian yang informatif dan padat (maks 90 karakter), tanpa tanda kutip
2. Buat NARASI ringkasan harian dalam 4-6 paragraf singkat yang merangkum tema-tema utama hari ini. Setiap paragraf fokus pada satu tema/kategori. Gunakan bahasa Indonesia profesional dan jelas.

Format output HARUS PERSIS seperti ini:
JUDUL: [judul di sini]
[Paragraf 1]

[Paragraf 2]

[dst...]`;

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 1200,
      }),
    });

    if (!aiResponse.ok) {
      const err = await aiResponse.text();
      throw new Error(`AI error ${aiResponse.status}: ${err}`);
    }

    const aiData = await aiResponse.json();
    const aiText = aiData.choices[0].message.content.trim();

    const titleMatch = aiText.match(/JUDUL:\s*(.+)/);
    const dailyTitle = titleMatch ? titleMatch[1].trim() : `Rekap Berita Ekonomi ${tanggalFormatted}`;
    const dailySummary = aiText.replace(/JUDUL:.*\n?/, "").trim();

    // Simpan ke daily_summaries
    const { error: insertError } = await supabase.from("daily_summaries").insert({
      summary_date: dateStr,
      title: dailyTitle,
      summary: dailySummary,
      article_count: flashArticles.length,
      digest_count: digestArticles.length,
      top_categories: topCategories,
    });

    if (insertError) throw insertError;

    // Hapus semua artikel dari tanggal tersebut
    const allIds = articles?.map(a => a.id) || [];
    if (allIds.length > 0) {
      const { error: deleteError } = await supabase
        .from("news")
        .delete()
        .in("id", allIds);
      if (deleteError) throw deleteError;
    }

    return new Response(JSON.stringify({
      success: true,
      date: dateStr,
      articles_archived: flashArticles.length,
      digests_archived: digestArticles.length,
      articles_deleted: allIds.length,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (e) {
    console.error("create-daily-summary error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
