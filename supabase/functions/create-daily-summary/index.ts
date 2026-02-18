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
    // 1. RINGKASAN EKONOMI HARIAN
    // =========================================================
    const { data: existingEconomy } = await supabase
      .from("daily_summaries")
      .select("id")
      .eq("summary_date", dateStr)
      .eq("type", "economy")
      .single();

    if (!existingEconomy) {
      const { data: economyArticles, error: econErr } = await supabase
        .from("news")
        .select("*")
        .gte("published_at", dayStart)
        .lte("published_at", dayEnd)
        .eq("is_crypto", false)
        .order("published_at", { ascending: true });

      if (econErr) throw econErr;

      const flashArticles = economyArticles?.filter(a => !a.is_digest) || [];
      const digestArticles = economyArticles?.filter(a => a.is_digest) || [];

      if (flashArticles.length > 0 || digestArticles.length > 0) {
        const categoryCounts: Record<string, number> = {};
        economyArticles?.forEach(a => { categoryCounts[a.category] = (categoryCounts[a.category] || 0) + 1; });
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

        const economyPrompt = `Kamu adalah editor berita ekonomi Indonesia. Berikut adalah rekap seluruh berita ekonomi yang terbit pada tanggal ${tanggalFormatted}:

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
            messages: [{ role: "user", content: economyPrompt }],
            max_tokens: 1200,
          }),
        });

        if (!aiResponse.ok) throw new Error(`AI error ${aiResponse.status}: ${await aiResponse.text()}`);

        const aiData = await aiResponse.json();
        const aiText = aiData.choices[0].message.content.trim();
        const titleMatch = aiText.match(/JUDUL:\s*(.+)/);
        const dailyTitle = titleMatch ? titleMatch[1].trim() : `Rekap Berita Ekonomi ${tanggalFormatted}`;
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

        // Hapus artikel ekonomi dari tanggal tersebut
        const allIds = economyArticles?.map(a => a.id) || [];
        if (allIds.length > 0) {
          await supabase.from("news").delete().in("id", allIds);
        }

        results.push({ type: "economy", articles_archived: flashArticles.length, digests_archived: digestArticles.length });
      } else {
        results.push({ type: "economy", message: "No economy articles found" });
      }
    } else {
      results.push({ type: "economy", message: "Already exists" });
    }

    // =========================================================
    // 2. RINGKASAN KRIPTO HARIAN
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

        // Hapus artikel kripto dari tanggal tersebut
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
    // 3. CLEANUP AMAN: Hapus berita kripto lama HANYA jika
    //    sudah ada arsip untuk tanggal tersebut (zero data loss)
    // =========================================================
    const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    // Ambil berita kripto yang sudah > 24 jam
    const { data: oldCryptoNews } = await supabase
      .from("news")
      .select("id, published_at")
      .eq("is_crypto", true)
      .lt("created_at", cutoff24h);

    if (oldCryptoNews && oldCryptoNews.length > 0) {
      // Kelompokkan berdasarkan tanggal publish (WIB)
      const dateGroups: Record<string, string[]> = {};
      for (const article of oldCryptoNews) {
        const pubDate = new Date(article.published_at);
        // Konversi ke WIB (UTC+7)
        pubDate.setUTCHours(pubDate.getUTCHours() + 7);
        const artDateStr = pubDate.toISOString().split("T")[0];
        if (!dateGroups[artDateStr]) dateGroups[artDateStr] = [];
        dateGroups[artDateStr].push(article.id);
      }

      let cleanupDeleted = 0;
      for (const [artDate, ids] of Object.entries(dateGroups)) {
        // Cek apakah sudah ada arsip kripto untuk tanggal ini
        const { data: archive } = await supabase
          .from("daily_summaries")
          .select("id")
          .eq("summary_date", artDate)
          .eq("type", "crypto")
          .single();

        if (archive) {
          // Aman untuk dihapus — sudah ada arsipnya
          await supabase.from("news").delete().in("id", ids);
          cleanupDeleted += ids.length;
        }
        // Jika belum ada arsip, biarkan — akan diarsip saat midnight run
      }

      if (cleanupDeleted > 0) {
        results.push({ type: "cleanup", deleted: cleanupDeleted });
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
