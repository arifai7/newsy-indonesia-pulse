import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function getAIConfig(): { url: string; headers: Record<string, string>; model: string } | null {
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  if (lovableKey) {
    return {
      url: "https://ai.gateway.lovable.dev/v1/chat/completions",
      headers: { Authorization: `Bearer ${lovableKey}`, "Content-Type": "application/json" },
      model: "google/gemini-2.5-flash",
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

    const ai = getAIConfig();
    if (!ai) {
      return new Response(JSON.stringify({ error: "No AI config" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Find messy archives: summaries that don't contain paragraph breaks (just raw headline lists)
    const { data: messyArchives, error } = await supabase
      .from("daily_summaries")
      .select("*")
      .order("summary_date", { ascending: false });

    if (error) throw error;

    // Filter: messy = no double newline (no paragraphs) AND long text (>500 chars = likely raw list)
    const toFix = (messyArchives || []).filter(a => {
      const hasParas = a.summary.includes("\n\n");
      const isLong = a.summary.length > 500;
      const looksLikeList = (a.summary.match(/\(/g) || []).length > 5; // many (Source) patterns
      return !hasParas && isLong && looksLikeList;
    });

    if (toFix.length === 0) {
      return new Response(JSON.stringify({ success: true, message: "No messy archives found", checked: messyArchives?.length }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const results: Array<{ id: string; date: string; type: string; status: string }> = [];

    for (const archive of toFix) {
      const typeLabel = archive.type === "crypto" ? "kripto" : archive.type === "global" ? "ekonomi global" : "ekonomi domestik Indonesia";

      const prompt = `Kamu adalah editor berita ${typeLabel} senior. Berikut adalah daftar judul berita mentah dari tanggal ${archive.summary_date}:

${archive.summary.slice(0, 4000)}

Tugas kamu:
1. Buat JUDUL ringkasan harian yang informatif dan padat (maks 90 karakter), tanpa tanda kutip
2. Tulis ulang menjadi NARASI ringkasan harian yang enak dibaca dalam 4-6 paragraf. Kelompokkan berita berdasarkan tema (kebijakan fiskal, pasar, komoditas, geopolitik, dll). Sebutkan data/angka jika ada. Gunakan bahasa Indonesia profesional dan mengalir.

Format output HARUS PERSIS seperti ini:
JUDUL: [judul di sini]
[Paragraf 1]

[Paragraf 2]

[dst...]`;

      try {
        const aiRes = await fetch(ai.url, {
          method: "POST",
          headers: ai.headers,
          body: JSON.stringify({
            model: ai.model,
            messages: [{ role: "user", content: prompt }],
            max_tokens: 1500,
          }),
        });

        if (!aiRes.ok) {
          console.error(`AI rewrite failed (${aiRes.status}) for ${archive.id}`);
          results.push({ id: archive.id, date: archive.summary_date, type: archive.type, status: `ai_error_${aiRes.status}` });
          continue;
        }

        const aiData = await aiRes.json();
        const aiText = aiData.choices[0].message.content.trim();

        const titleMatch = aiText.match(/JUDUL:\s*(.+)/);
        const newTitle = titleMatch ? titleMatch[1].trim() : archive.title;
        const newSummary = aiText.replace(/JUDUL:.*\n?/, "").trim();

        if (newSummary.length < 100) {
          results.push({ id: archive.id, date: archive.summary_date, type: archive.type, status: "ai_output_too_short" });
          continue;
        }

        const { error: updateError } = await supabase
          .from("daily_summaries")
          .update({ title: newTitle, summary: newSummary })
          .eq("id", archive.id);

        if (updateError) {
          results.push({ id: archive.id, date: archive.summary_date, type: archive.type, status: `update_error: ${updateError.message}` });
        } else {
          results.push({ id: archive.id, date: archive.summary_date, type: archive.type, status: "rewritten" });
        }
      } catch (err) {
        console.error(`Error rewriting ${archive.id}:`, err);
        results.push({ id: archive.id, date: archive.summary_date, type: archive.type, status: "error" });
      }
    }

    return new Response(JSON.stringify({ success: true, fixed: results.filter(r => r.status === "rewritten").length, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("rewrite-archive error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
