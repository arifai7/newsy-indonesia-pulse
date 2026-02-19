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

    // Target: kemarin (hari penuh dalam zona WIB/UTC+7)
    const targetDate = new Date();
    targetDate.setUTCHours(targetDate.getUTCHours() - 7); // shift ke WIB
    targetDate.setDate(targetDate.getDate() - 1);
    const dateStr = targetDate.toISOString().split("T")[0]; // YYYY-MM-DD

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
2. Buat NARASI ringkasan harian dalam 4-6 paragraf singkat yang merangkum tema-tema utama hari ini. Setiap paragraf fokus pada satu tema/kategori. Gunakan bahasa Indonesia profesional dan jelas.

Format output HARUS PERSIS seperti ini:
JUDUL: [judul di sini]
[Paragraf 1]

[Paragraf 2]

[dst...]`;

        const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [{ role: "user", content: domesticPrompt }],
            max_tokens: 1200,
          }),
        });

        if (!aiResponse.ok) throw new Error(`AI error ${aiResponse.status}: ${await aiResponse.text()}`);

        const aiData = await aiResponse.json();
        const aiText = aiData.choices[0].message.content.trim();
        const titleMatch = aiText.match(/JUDUL:\s*(.+)/);
        const dailyTitle = titleMatch ? titleMatch[1].trim() : `Rekap Berita Domestik ${tanggalFormatted}`;
        const dailySummary = aiText.replace(/JUDUL:.*\n?/, "").trim();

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

        // Hapus artikel domestik dari tanggal tersebut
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

        const globalPrompt = `Kamu adalah analis ekonomi global. Berikut adalah rekap seluruh berita ekonomi internasional yang terbit pada tanggal ${tanggalFormatted}:

DAFTAR BERITA GLOBAL:
${globalContext}

Total: ${globalFlash.length} berita global.

Tugas kamu:
1. Buat JUDUL ringkasan harian global yang informatif dan padat (maks 90 karakter), tanpa tanda kutip
2. Buat NARASI ringkasan dalam 3-5 paragraf singkat yang merangkum tema-tema utama hari ini di pasar global. Setiap paragraf fokus pada satu tema/wilayah. Gunakan bahasa Indonesia profesional.

Format output HARUS PERSIS seperti ini:
JUDUL: [judul di sini]
[Paragraf 1]

[Paragraf 2]

[dst...]`;

        const aiGlobResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [{ role: "user", content: globalPrompt }],
            max_tokens: 1000,
          }),
        });

        if (!aiGlobResponse.ok) throw new Error(`AI global error ${aiGlobResponse.status}: ${await aiGlobResponse.text()}`);

        const aiGlobData = await aiGlobResponse.json();
        const aiGlobText = aiGlobData.choices[0].message.content.trim();
        const globTitleMatch = aiGlobText.match(/JUDUL:\s*(.+)/);
        const globalTitle = globTitleMatch ? globTitleMatch[1].trim() : `Rekap Berita Global ${tanggalFormatted}`;
        const globalSummary = aiGlobText.replace(/JUDUL:.*\n?/, "").trim();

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

        const cryptoPrompt = `Kamu adalah analis kripto dan blockchain. Berikut adalah rekap seluruh berita kripto yang terbit pada tanggal ${tanggalFormatted}:

DAFTAR BERITA KRIPTO:
${cryptoContext}

Total: ${cryptoArticles.length} berita kripto.

Tugas kamu:
1. Buat JUDUL ringkasan harian kripto yang informatif dan padat (maks 90 karakter), tanpa tanda kutip
2. Buat NARASI ringkasan dalam 3-5 paragraf singkat yang merangkum tema-tema utama hari ini di pasar kripto. Setiap paragraf fokus pada satu aset/tema (BTC, ETH, DeFi, regulasi, dll). Gunakan bahasa Indonesia profesional. Sertakan angka atau persentase jika tersedia.

Format output HARUS PERSIS seperti ini:
JUDUL: [judul di sini]
[Paragraf 1]

[Paragraf 2]

[dst...]`;

        const aiCryptoResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [{ role: "user", content: cryptoPrompt }],
            max_tokens: 1000,
          }),
        });

        if (!aiCryptoResponse.ok) throw new Error(`AI crypto error ${aiCryptoResponse.status}: ${await aiCryptoResponse.text()}`);

        const aiCryptoData = await aiCryptoResponse.json();
        const aiCryptoText = aiCryptoData.choices[0].message.content.trim();
        const cryptoTitleMatch = aiCryptoText.match(/JUDUL:\s*(.+)/);
        const cryptoTitle = cryptoTitleMatch ? cryptoTitleMatch[1].trim() : `Rekap Kripto ${tanggalFormatted}`;
        const cryptoSummary = aiCryptoText.replace(/JUDUL:.*\n?/, "").trim();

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
    // 4. CLEANUP AMAN: Hapus berita kripto lama yang sudah diarsip
    // =========================================================
    const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: oldCryptoNews } = await supabase
      .from("news")
      .select("id, published_at")
      .eq("is_crypto", true)
      .lt("created_at", cutoff24h);

    if (oldCryptoNews && oldCryptoNews.length > 0) {
      const dateGroups: Record<string, string[]> = {};
      for (const article of oldCryptoNews) {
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
          .eq("type", "crypto")
          .single();

        if (archive) {
          await supabase.from("news").delete().in("id", ids);
          cleanupDeleted += ids.length;
        }
      }

      if (cleanupDeleted > 0) {
        results.push({ type: "cleanup_crypto", deleted: cleanupDeleted });
      }
    }

    // Cleanup global lama yang sudah diarsip
    const { data: oldGlobalNews } = await supabase
      .from("news")
      .select("id, published_at")
      .eq("is_global", true)
      .lt("created_at", cutoff24h);

    if (oldGlobalNews && oldGlobalNews.length > 0) {
      const dateGroups: Record<string, string[]> = {};
      for (const article of oldGlobalNews) {
        const pubDate = new Date(article.published_at);
        pubDate.setUTCHours(pubDate.getUTCHours() + 7);
        const artDateStr = pubDate.toISOString().split("T")[0];
        if (!dateGroups[artDateStr]) dateGroups[artDateStr] = [];
        dateGroups[artDateStr].push(article.id);
      }

      let cleanupGlobalDeleted = 0;
      for (const [artDate, ids] of Object.entries(dateGroups)) {
        const { data: archive } = await supabase
          .from("daily_summaries")
          .select("id")
          .eq("summary_date", artDate)
          .eq("type", "global")
          .single();

        if (archive) {
          await supabase.from("news").delete().in("id", ids);
          cleanupGlobalDeleted += ids.length;
        }
      }

      if (cleanupGlobalDeleted > 0) {
        results.push({ type: "cleanup_global", deleted: cleanupGlobalDeleted });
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
