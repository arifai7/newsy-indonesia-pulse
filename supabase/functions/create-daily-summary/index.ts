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

async function callAI(prompt: string, maxTokens = 1000): Promise<string | null> {
  const ai = getAIConfig();
  if (!ai) return null;
  try {
    const res = await fetch(ai.url, {
      method: "POST",
      headers: ai.headers,
      body: JSON.stringify({
        model: ai.model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: maxTokens,
      }),
    });
    if (!res.ok) {
      console.error(`AI daily summary call failed: ${res.status}`);
      return null;
    }
    const data = await res.json();
    return data.choices[0].message.content.trim();
  } catch (err) {
    console.error("AI daily summary error:", err);
    return null;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    

    const targetDate = new Date();
    targetDate.setUTCHours(targetDate.getUTCHours() - 7);
    targetDate.setDate(targetDate.getDate() - 1);
    const dateStr = targetDate.toISOString().split("T")[0];

    const dayStart = `${dateStr}T00:00:00+07:00`;
    const dayEnd = `${dateStr}T23:59:59+07:00`;

    const tanggalFormatted = new Date(dateStr).toLocaleDateString("id-ID", {
      weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta"
    });

    const results: Record<string, unknown>[] = [];

    // =========================================================
    // 1. RINGKASAN DOMESTIK HARIAN
    // =========================================================
    const { data: existingDomestic } = await supabase
      .from("daily_summaries")
      .select("id")
      .eq("summary_date", dateStr)
      .eq("type", "economy")
      .single();

    if (!existingDomestic) {
      const { data: domesticArticles, error: domErr } = await supabase
        .from("news")
        .select("*")
        .gte("published_at", dayStart)
        .lte("published_at", dayEnd)
        .eq("is_crypto", false)
        .eq("is_global", false)
        .order("published_at", { ascending: true });

      if (domErr) throw domErr;

      const flashArticles = domesticArticles?.filter(a => !a.is_digest) || [];
      const digestArticles = domesticArticles?.filter(a => a.is_digest) || [];

      if (flashArticles.length > 0 || digestArticles.length > 0) {
        const categoryCounts: Record<string, number> = {};
        domesticArticles?.forEach(a => { categoryCounts[a.category] = (categoryCounts[a.category] || 0) + 1; });
        const topCategories = Object.entries(categoryCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([cat]) => cat);

        const digestContext = digestArticles.map((a, i) =>
          `[RANGKUMAN ${i + 1}] ${a.title}\n${a.summary?.slice(0, 400) || ""}`
        ).join("\n\n");

        const flashContext = flashArticles.slice(0, 30).map((a, i) =>
          `[BERITA ${i + 1}] ${a.source}: ${a.title}`
        ).join("\n");

        const domesticPrompt = `Kamu adalah editor berita ekonomi Indonesia. Berikut adalah rekap seluruh berita ekonomi domestik Indonesia yang terbit pada tanggal ${tanggalFormatted}:

RANGKUMAN-RANGKUMAN HARIAN:
${digestContext || "(tidak ada)"}

DAFTAR BERITA FLASH:
${flashContext || "(tidak ada)"}

Total: ${flashArticles.length} berita flash, ${digestArticles.length} rangkuman.
Kategori utama hari ini: ${topCategories.join(", ")}.

Tugas kamu:
1. Buat JUDUL ringkasan harian yang informatif dan padat (maks 90 karakter), tanpa tanda kutip
2. Buat NARASI ringkasan harian dalam 4-6 paragraf singkat.

Format output HARUS PERSIS seperti ini:
JUDUL: [judul di sini]
[Paragraf 1]

[Paragraf 2]

[dst...]`;

        const aiText = await callAI(domesticPrompt, 1200);
        let dailyTitle = `Rekap Berita Domestik ${tanggalFormatted}`;
        let dailySummary = flashArticles.map(a => `${a.title} (${a.source})`).join(". ");

        if (aiText) {
          const titleMatch = aiText.match(/JUDUL:\s*(.+)/);
          dailyTitle = titleMatch ? titleMatch[1].trim() : dailyTitle;
          dailySummary = aiText.replace(/JUDUL:.*\n?/, "").trim() || dailySummary;
        }

        const { error: insertError } = await supabase.from("daily_summaries").insert({
          summary_date: dateStr,
          title: dailyTitle,
          summary: dailySummary,
          article_count: flashArticles.length,
          digest_count: digestArticles.length,
          top_categories: topCategories,
          type: "economy",
        });

        if (insertError) throw insertError;

        const allIds = domesticArticles?.map(a => a.id) || [];
        if (allIds.length > 0) {
          await supabase.from("news").delete().in("id", allIds);
        }

        results.push({ type: "economy", articles_archived: flashArticles.length, digests_archived: digestArticles.length });
      } else {
        results.push({ type: "economy", message: "No domestic articles found" });
      }
    } else {
      results.push({ type: "economy", message: "Already exists" });
    }

    // =========================================================
    // 2. RINGKASAN GLOBAL HARIAN
    // =========================================================
    const { data: existingGlobal } = await supabase
      .from("daily_summaries")
      .select("id")
      .eq("summary_date", dateStr)
      .eq("type", "global")
      .single();

    if (!existingGlobal) {
      const { data: globalArticles, error: globErr } = await supabase
        .from("news")
        .select("*")
        .gte("published_at", dayStart)
        .lte("published_at", dayEnd)
        .eq("is_crypto", false)
        .eq("is_global", true)
        .order("published_at", { ascending: true });

      if (globErr) throw globErr;

      const globalFlash = globalArticles?.filter(a => !a.is_digest) || [];
      const globalDigests = globalArticles?.filter(a => a.is_digest) || [];

      if (globalFlash.length > 0 || globalDigests.length > 0) {
        const globalCatCounts: Record<string, number> = {};
        globalArticles?.forEach(a => { globalCatCounts[a.category] = (globalCatCounts[a.category] || 0) + 1; });
        const globalTopCats = Object.entries(globalCatCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([cat]) => cat);

        const globalContext = globalFlash.slice(0, 40).map((a, i) =>
          `[BERITA ${i + 1}] ${a.source}: ${a.title}\n${a.summary?.slice(0, 200) || ""}`
        ).join("\n\n");

        const globalPrompt = `Kamu adalah analis ekonomi global. Berikut adalah rekap berita ekonomi internasional pada tanggal ${tanggalFormatted}:

DAFTAR BERITA GLOBAL:
${globalContext}

Total: ${globalFlash.length} berita global.

Tugas kamu:
1. Buat JUDUL ringkasan harian global (maks 90 karakter), tanpa tanda kutip
2. Buat NARASI ringkasan dalam 3-5 paragraf singkat.

Format output HARUS PERSIS seperti ini:
JUDUL: [judul di sini]
[Paragraf 1]

[Paragraf 2]

[dst...]`;

        const aiGlobText = await callAI(globalPrompt, 1000);
        let globalTitle = `Rekap Berita Global ${tanggalFormatted}`;
        let globalSummary = globalFlash.map(a => `${a.title} (${a.source})`).join(". ");

        if (aiGlobText) {
          const globTitleMatch = aiGlobText.match(/JUDUL:\s*(.+)/);
          globalTitle = globTitleMatch ? globTitleMatch[1].trim() : globalTitle;
          globalSummary = aiGlobText.replace(/JUDUL:.*\n?/, "").trim() || globalSummary;
        }

        const { error: globInsertError } = await supabase.from("daily_summaries").insert({
          summary_date: dateStr,
          title: globalTitle,
          summary: globalSummary,
          article_count: globalFlash.length,
          digest_count: globalDigests.length,
          top_categories: globalTopCats,
          type: "global",
        });

        if (globInsertError) throw globInsertError;

        const globalIds = globalArticles?.map(a => a.id) || [];
        if (globalIds.length > 0) {
          await supabase.from("news").delete().in("id", globalIds);
        }

        results.push({ type: "global", articles_archived: globalFlash.length });
      } else {
        results.push({ type: "global", message: "No global articles found" });
      }
    } else {
      results.push({ type: "global", message: "Already exists" });
    }

    // =========================================================
    // 3. RINGKASAN KRIPTO HARIAN
    // =========================================================
    const { data: existingCrypto } = await supabase
      .from("daily_summaries")
      .select("id")
      .eq("summary_date", dateStr)
      .eq("type", "crypto")
      .single();

    if (!existingCrypto) {
      const { data: cryptoArticles, error: cryptoErr } = await supabase
        .from("news")
        .select("*")
        .gte("published_at", dayStart)
        .lte("published_at", dayEnd)
        .eq("is_crypto", true)
        .order("published_at", { ascending: true });

      if (cryptoErr) throw cryptoErr;

      if (cryptoArticles && cryptoArticles.length > 0) {
        const cryptoContext = cryptoArticles.slice(0, 40).map((a, i) =>
          `[BERITA ${i + 1}] ${a.source}: ${a.title}\n${a.summary?.slice(0, 200) || ""}`
        ).join("\n\n");

        const cryptoPrompt = `Kamu adalah analis kripto dan blockchain. Berikut adalah rekap berita kripto pada tanggal ${tanggalFormatted}:

DAFTAR BERITA KRIPTO:
${cryptoContext}

Total: ${cryptoArticles.length} berita kripto.

Tugas kamu:
1. Buat JUDUL ringkasan harian kripto (maks 90 karakter), tanpa tanda kutip
2. Buat NARASI ringkasan dalam 3-5 paragraf singkat.

Format output HARUS PERSIS seperti ini:
JUDUL: [judul di sini]
[Paragraf 1]

[Paragraf 2]

[dst...]`;

        const aiCryptoText = await callAI(cryptoPrompt, 1000);
        let cryptoTitle = `Rekap Kripto ${tanggalFormatted}`;
        let cryptoSummary = cryptoArticles.map(a => `${a.title} (${a.source})`).join(". ");

        if (aiCryptoText) {
          const cryptoTitleMatch = aiCryptoText.match(/JUDUL:\s*(.+)/);
          cryptoTitle = cryptoTitleMatch ? cryptoTitleMatch[1].trim() : cryptoTitle;
          cryptoSummary = aiCryptoText.replace(/JUDUL:.*\n?/, "").trim() || cryptoSummary;
        }

        const { error: cryptoInsertError } = await supabase.from("daily_summaries").insert({
          summary_date: dateStr,
          title: cryptoTitle,
          summary: cryptoSummary,
          article_count: cryptoArticles.length,
          digest_count: 0,
          top_categories: ["Kripto"],
          type: "crypto",
        });

        if (cryptoInsertError) throw cryptoInsertError;

        const cryptoIds = cryptoArticles.map(a => a.id);
        if (cryptoIds.length > 0) {
          await supabase.from("news").delete().in("id", cryptoIds);
        }

        results.push({ type: "crypto", articles_archived: cryptoArticles.length });
      } else {
        results.push({ type: "crypto", message: "No crypto articles found" });
      }
    } else {
      results.push({ type: "crypto", message: "Already exists" });
    }

    // =========================================================
    // 4. CLEANUP AMAN
    // =========================================================
    const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    for (const cleanupType of [
      { filter: { is_crypto: true }, summaryType: "crypto" },
      { filter: { is_global: true }, summaryType: "global" },
    ]) {
      const { data: oldNews } = await supabase
        .from("news")
        .select("id, published_at")
        .match(cleanupType.filter)
        .lt("created_at", cutoff24h);

      if (oldNews && oldNews.length > 0) {
        const dateGroups: Record<string, string[]> = {};
        for (const article of oldNews) {
          const pubDate = new Date(article.published_at);
          pubDate.setUTCHours(pubDate.getUTCHours() + 7);
          const artDateStr = pubDate.toISOString().split("T")[0];
          if (!dateGroups[artDateStr]) dateGroups[artDateStr] = [];
          dateGroups[artDateStr].push(article.id);
        }

        let cleanupDeleted = 0;
        for (const [artDate, ids] of Object.entries(dateGroups)) {
          const { data: archive } = await supabase
            .from("daily_summaries")
            .select("id")
            .eq("summary_date", artDate)
            .eq("type", cleanupType.summaryType)
            .single();

          if (archive) {
            await supabase.from("news").delete().in("id", ids);
            cleanupDeleted += ids.length;
          }
        }

        if (cleanupDeleted > 0) {
          results.push({ type: `cleanup_${cleanupType.summaryType}`, deleted: cleanupDeleted });
        }
      }
    }

    return new Response(JSON.stringify({ success: true, date: dateStr, results }), {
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
