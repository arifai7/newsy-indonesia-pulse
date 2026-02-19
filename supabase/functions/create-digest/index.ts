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

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const since = new Date(Date.now() - 6 * 60 * 1000).toISOString(); // 6 menit buffer

    // Ambil artikel Domestik yang belum di-digest
    const { data: domesticArticles, error: domErr } = await supabase
      .from("news")
      .select("*")
      .eq("is_digest", false)
      .eq("is_crypto", false)
      .eq("is_global", false)
      .is("digested_at", null)
      .gte("created_at", since)
      .order("created_at", { ascending: true });

    if (domErr) throw domErr;

    // Ambil artikel Global yang belum di-digest
    const { data: globalArticles, error: globErr } = await supabase
      .from("news")
      .select("*")
      .eq("is_digest", false)
      .eq("is_crypto", false)
      .eq("is_global", true)
      .is("digested_at", null)
      .gte("created_at", since)
      .order("created_at", { ascending: true });

    if (globErr) throw globErr;

    const hasDomestic = domesticArticles && domesticArticles.length >= 2;
    const hasGlobal = globalArticles && globalArticles.length >= 2;

    // Perlu setidaknya satu sumber dengan minimal 2 artikel
    if (!hasDomestic && !hasGlobal) {
      return new Response(JSON.stringify({
        success: true,
        message: "Not enough articles for digest",
        domestic: domesticArticles?.length ?? 0,
        global: globalArticles?.length ?? 0,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // =========================================================
    // Buat ringkasan per sumber menggunakan AI
    // =========================================================
    let domesticSummary = "";
    let globalSummary = "";
    let combinedTitle = "";

    if (hasDomestic) {
      const domesticContext = domesticArticles!.map((a, i) =>
        `[${i + 1}] ${a.source}: ${a.title}\n${a.summary || a.raw_content?.slice(0, 300) || ""}`
      ).join("\n\n");

      const domPrompt = `Kamu adalah editor berita ekonomi Indonesia. Berikut ${domesticArticles!.length} berita ekonomi domestik Indonesia:

${domesticContext}

Buat 3-5 poin ringkasan yang menggabungkan semua berita ini. Fokus pada angka konkret, kebijakan, dan dampak pasar.

Format output HARUS PERSIS seperti ini (langsung poin-poin, tanpa kalimat pengantar):
• [Poin berita ringkas (Nama Sumber)]
• [dst...]

Tulis nama sumber dalam tanda kurung di akhir setiap poin, contoh: (CNBC Indonesia), (Katadata), (Bloomberg Technoz). Gunakan bahasa Indonesia profesional. Tidak perlu kata "sumber" sebelum nama sumber.`;

      const domRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [{ role: "user", content: domPrompt }],
          max_tokens: 500,
        }),
      });

      if (domRes.ok) {
        const domData = await domRes.json();
        domesticSummary = domData.choices[0].message.content.trim();
      }
    }

    if (hasGlobal) {
      const globalContext = globalArticles!.map((a, i) =>
        `[${i + 1}] ${a.source}: ${a.title}\n${a.summary || a.raw_content?.slice(0, 300) || ""}`
      ).join("\n\n");

      const globPrompt = `Kamu adalah editor berita ekonomi global. Berikut ${globalArticles!.length} berita ekonomi internasional:

${globalContext}

Buat 3-5 poin ringkasan yang menggabungkan semua berita ini. Fokus pada angka konkret, kebijakan bank sentral, dan pergerakan pasar global.

Format output HARUS PERSIS seperti ini (langsung poin-poin, tanpa kalimat pengantar):
• [Poin berita ringkas (Nama Sumber)]
• [dst...]

Tulis nama sumber dalam tanda kurung di akhir setiap poin, contoh: (Bloomberg), (Reuters), (WSJ). Gunakan bahasa Indonesia profesional. Tidak perlu kata "sumber" sebelum nama sumber.`;

      const globRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [{ role: "user", content: globPrompt }],
          max_tokens: 500,
        }),
      });

      if (globRes.ok) {
        const globData = await globRes.json();
        globalSummary = globData.choices[0].message.content.trim();
      }
    }

    // Buat judul gabungan
    const titleSources: string[] = [];
    if (hasDomestic) titleSources.push("Domestik");
    if (hasGlobal) titleSources.push("Global");

    const titlePrompt = `Berikan satu judul ringkas dalam Bahasa Indonesia (maks 80 karakter) untuk kilasan berita ${titleSources.join(" & ")} berikut:
${hasDomestic ? `\nDomestik:\n${domesticSummary.slice(0, 300)}` : ""}
${hasGlobal ? `\nGlobal:\n${globalSummary.slice(0, 300)}` : ""}

Hanya tulis judulnya saja, tanpa tanda kutip.`;

    const titleRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
        messages: [{ role: "user", content: titlePrompt }],
        max_tokens: 100,
      }),
    });

    if (titleRes.ok) {
      const titleData = await titleRes.json();
      combinedTitle = titleData.choices[0].message.content.trim().replace(/^["']|["']$/g, "");
    }

    if (!combinedTitle) {
      combinedTitle = `Kilasan ${titleSources.join(" & ")} Terkini`;
    }

    // Susun summary gabungan dengan penanda seksi
    const sections: string[] = [];
    if (hasDomestic && domesticSummary) {
      sections.push(`DOMESTIK:\n${domesticSummary}`);
    }
    if (hasGlobal && globalSummary) {
      sections.push(`GLOBAL:\n${globalSummary}`);
    }
    const combinedSummary = sections.join("\n\nGLOBAL_SECTION_SEPARATOR\n\n").replace("DOMESTIK:\n", "").replace("GLOBAL:\n", "");

    // Susun ulang dengan marker yang benar
    const finalSections: string[] = [];
    if (hasDomestic && domesticSummary) {
      finalSections.push(`__DOMESTIK__\n${domesticSummary}`);
    }
    if (hasGlobal && globalSummary) {
      finalSections.push(`__GLOBAL__\n${globalSummary}`);
    }
    const finalSummary = finalSections.join("\n\n");

    // Batalkan jika tidak ada summary yang berhasil dibuat
    if (!domesticSummary && !globalSummary) {
      return new Response(JSON.stringify({
        success: true,
        message: "AI summary generation failed, digest skipped",
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Sumber unik gabungan
    const allArticles = [...(domesticArticles || []), ...(globalArticles || [])];
    const uniqueSources = [...new Set(allArticles.map(a => a.source))].join(", ");
    const totalCount = allArticles.length;

    // Tentukan kategori dominan
    const categoryCounts: Record<string, number> = {};
    allArticles.forEach(a => { categoryCounts[a.category] = (categoryCounts[a.category] || 0) + 1; });
    const dominantCategory = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "Makro";

    // is_global: true hanya jika digest hanya berisi artikel global (tidak ada domestik)
    const digestIsGlobal = !hasDomestic && hasGlobal;

    // Insert digest gabungan ke tabel news
    const { error: insertError } = await supabase.from("news").insert({
      title: combinedTitle,
      summary: finalSummary,
      original_url: `https://digest-${Date.now()}`,
      source: `Kilasan · ${uniqueSources}`,
      category: dominantCategory,
      published_at: new Date().toISOString(),
      is_digest: true,
      is_crypto: false,
      is_global: digestIsGlobal,
      source_count: totalCount,
      raw_content: allArticles.map((a, i) => `[${i+1}] ${a.source}: ${a.title}`).join("\n"),
    } as Record<string, unknown>);

    if (insertError) throw insertError;

    // Tandai artikel sebagai sudah di-digest
    const allIds = allArticles.map(a => a.id);
    if (allIds.length > 0) {
      await supabase.from("news").update({ digested_at: new Date().toISOString() }).in("id", allIds);
    }

    // Kirim digest ke Telegram (fire-and-forget)
    const timeStr = new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta",
    });
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    fetch(`${supabaseUrl}/functions/v1/send-to-telegram`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseAnonKey}` },
      body: JSON.stringify({ title: combinedTitle, summary: finalSummary, time: timeStr }),
    }).catch((err) => console.error("Failed to send to Telegram:", err));

    return new Response(JSON.stringify({
      success: true,
      digest_created: true,
      domestic_articles: domesticArticles?.length ?? 0,
      global_articles: globalArticles?.length ?? 0,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (e) {
    console.error("create-digest error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
