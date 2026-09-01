import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

interface AIProvider { url: string; headers: Record<string, string>; model: string; name: string }

function getAllAIProviders(): AIProvider[] {
  const providers: AIProvider[] = [];
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  if (lovableKey) {
    providers.push({
      name: "Lovable",
      url: "https://ai.gateway.lovable.dev/v1/chat/completions",
      headers: { Authorization: `Bearer ${lovableKey}`, "Content-Type": "application/json" },
      model: "google/gemini-2.5-flash-lite",
    });
  }
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (geminiKey) {
    providers.push({
      name: "Gemini",
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      headers: { Authorization: `Bearer ${geminiKey}`, "Content-Type": "application/json" },
      model: "gemini-2.5-flash-lite",
    });
  }
  const deepseekKey = Deno.env.get("DEEPSEEK_API_KEY");
  if (deepseekKey) {
    providers.push({
      name: "DeepSeek",
      url: "https://api.deepseek.com/chat/completions",
      headers: { Authorization: `Bearer ${deepseekKey}`, "Content-Type": "application/json" },
      model: "deepseek-chat",
    });
  }
  const byteplusKey = Deno.env.get("BYTEPLUS_API_KEY");
  if (byteplusKey) {
    providers.push({
      name: "BytePlus",
      url: "https://ark.ap-southeast.bytepluses.com/api/v3/chat/completions",
      headers: { Authorization: `Bearer ${byteplusKey}`, "Content-Type": "application/json" },
      model: "deepseek-v3-241226",
    });
  }
  return providers;
}

async function callAI(prompt: string, maxTokens = 1000): Promise<string | null> {
  const providers = getAllAIProviders();
  for (const provider of providers) {
    const MAX_RETRIES = provider.name === "Gemini" ? 1 : 0;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const res = await fetch(provider.url, {
          method: "POST",
          headers: provider.headers,
          body: JSON.stringify({
            model: provider.model,
            messages: [{ role: "user", content: prompt }],
            max_tokens: maxTokens,
          }),
        });
        if (res.status === 402) {
          console.warn(`${provider.name} returned 402, trying next...`);
          await res.text(); break;
        }
        if (res.status === 429) {
          const backoff = Math.pow(2, attempt + 1) * 2000;
          console.warn(`${provider.name} rate limited, waiting ${backoff / 1000}s`);
          await res.text();
          if (attempt < MAX_RETRIES) { await delay(backoff); continue; }
          break;
        }
        if (!res.ok) {
          console.error(`${provider.name} error: ${res.status}`);
          await res.text(); break;
        }
        const data = await res.json();
        console.log(`Daily summary AI succeeded via ${provider.name}`);
        return data.choices[0].message.content.trim();
      } catch (err) {
        console.error(`${provider.name} error:`, err);
        break;
      }
    }
  }
  return null;
}

/** Strip AI preamble text before JUDUL: marker and remove conversational filler */
function cleanAIOutput(raw: string): { title: string | null; body: string } {
  let text = raw;
  // Strip everything before JUDUL: marker
  const judulIdx = text.indexOf("JUDUL:");
  if (judulIdx > 0) text = text.substring(judulIdx);
  // Remove markdown artifacts
  text = text.replace(/---\n?/g, "").replace(/\*\*/g, "").replace(/\*([^*]+)\*/g, "$1").trim();
  // Remove common AI conversational preamble lines anywhere in text
  text = text.replace(/^(Tentu(?:\s+saja)?[,:]?\s*.*|Baik[,:]?\s*.*|Oke[,:]?\s*.*|Ini\s+(?:adalah\s+)?(?:draf|ringkasan|kilasan).*|Berikut(?:\s+ini)?\s+(?:adalah\s+)?(?:draf|ringkasan|kilasan).*|Saya\s+(?:akan|telah).*|Sebagai\s+Editor.*|Dengan\s+standar.*|Disajikan\s+dengan.*|Ini\s+\w+\s+Anda.*)\s*$/gim, "");
  text = text.replace(/^[^J•\n]*disajikan dengan standar[^\n]*\n?/gim, "");
  text = text.replace(/\n{3,}/g, "\n\n").trim();
  const titleMatch = text.match(/JUDUL:\s*(.+)/);
  const title = titleMatch ? titleMatch[1].trim().replace(/\*+$/g, "") : null;
  const body = text.replace(/JUDUL:.*\n?/, "").trim();
  return { title, body };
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
    const idsToDelete: string[] = []; // Collect all IDs, delete only after all summaries succeed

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

        const domesticPrompt = `Kamu adalah EDITOR KEPALA Bloomberg versi Indonesia. Tulis ringkasan harian dengan standar Bloomberg Terminal — setiap kata bermakna, presisi, enak dibaca.

DILARANG MUTLAK: Jangan tulis kalimat pengantar, sapaan, atau komentar seperti "Tentu", "Baik", "Berikut", "Ini draf", "disajikan dengan", "Sebagai Editor". Langsung mulai dari "JUDUL:".

STANDAR JUDUL (KRITIS):
- SALAH: "Rekap Berita Domestik Hari Ini" → kosong, nol informasi
- SALAH: "Keuangan Syariah Kompetitif, UMKM Permudah NIB" → subjek-predikat terbalik
- BENAR: "IHSG Melemah 1,2%, Rupiah Stabil di Tengah Keputusan BI Tahan Suku Bunga"
- Judul wajib menggambarkan 2-3 tema dominan dengan ANGKA. Maks 90 karakter.

KATA DILARANG: "mengalami", "terkait", "sejumlah", "beberapa", "perkembangan", "langkah".
KATA KERJA WAJIB SPESIFIK: "melonjak", "anjlok", "memangkas", "menetapkan", "menembus".

Berikut SELURUH berita ekonomi domestik Indonesia pada ${tanggalFormatted}:

RANGKUMAN HARIAN: ${digestContext || "(tidak ada)"}
BERITA FLASH: ${flashContext || "(tidak ada)"}
Total: ${flashArticles.length} flash, ${digestArticles.length} rangkuman. Kategori utama: ${topCategories.join(", ")}.

TUGAS:
1. JUDUL: Sebutkan 2-3 tema dominan + angka konkret. Subjek-predikat jelas.
2. NARASI: 4-6 paragraf, tiap paragraf = 1 tema. Tulis seperti kolom editorial Bloomberg — padat, presisi, setiap kalimat berisi fakta dan konteks.

Format PERSIS:
JUDUL: [judul]
[Paragraf 1]

[Paragraf 2]

[dst...]`;

        const aiText = await callAI(domesticPrompt, 1200);
        let dailyTitle = `Rekap Berita Domestik ${tanggalFormatted}`;
        let dailySummary = flashArticles.map(a => `${a.title} (${a.source})`).join(". ");

        if (aiText) {
          const parsed = cleanAIOutput(aiText);
          if (parsed.title) dailyTitle = parsed.title;
          if (parsed.body) dailySummary = parsed.body;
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
        idsToDelete.push(...allIds);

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

        const globalPrompt = `Kamu adalah EDITOR KEPALA Bloomberg/Reuters versi Indonesia. Standar penulisan: Bloomberg Terminal headlines + Financial Times editorial depth.

DILARANG MUTLAK: Jangan tulis kalimat pengantar, sapaan, atau komentar seperti "Tentu", "Baik", "Berikut", "Ini draf", "disajikan dengan", "Sebagai Editor". Langsung mulai dari "JUDUL:".

STANDAR JUDUL (KRITIS):
- SALAH: "Rekap Berita Global Hari Ini" → kosong
- BENAR: "Wall Street Rally 2,1%, Fed Beri Sinyal Dovish, Emas Tembus $2.400/oz"
- Judul wajib: 2-3 tema dominan + angka. Maks 90 karakter.

KATA DILARANG: "mengalami", "terkait", "sejumlah", "perkembangan", "langkah".

Berikut rekap berita ekonomi internasional pada ${tanggalFormatted}:

${globalContext}

Total: ${globalFlash.length} berita global.

TUGAS:
1. JUDUL: 2-3 tema dominan global + angka konkret.
2. NARASI: 3-5 paragraf, tiap paragraf = 1 tema/kawasan. Sebutkan indeks, persentase, keputusan bank sentral, dampak ke emerging market termasuk Indonesia.

Format PERSIS:
JUDUL: [judul]
[Paragraf 1]

[dst...]`;

        const aiGlobText = await callAI(globalPrompt, 1000);
        let globalTitle = `Rekap Berita Global ${tanggalFormatted}`;
        let globalSummary = globalFlash.map(a => `${a.title} (${a.source})`).join(". ");

        if (aiGlobText) {
          const parsed = cleanAIOutput(aiGlobText);
          if (parsed.title) globalTitle = parsed.title;
          if (parsed.body) globalSummary = parsed.body;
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
        idsToDelete.push(...globalIds);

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

        const cryptoPrompt = `Kamu adalah EDITOR KEPALA CoinDesk/The Block versi Indonesia dengan standar Bloomberg Terminal.

DILARANG MUTLAK: Jangan tulis kalimat pengantar, sapaan, atau komentar seperti "Tentu", "Baik", "Berikut", "Ini draf", "disajikan dengan", "Sebagai Editor". Langsung mulai dari "JUDUL:".

STANDAR JUDUL (KRITIS):
- SALAH: "Rekap Kripto Hari Ini" → kosong
- BENAR: "BTC Konsolidasi di $94K, Ethereum Upgrade Pectra Sukses, SEC Tunda ETF Solana"
- Judul wajib: 2-3 tema kripto dominan + angka harga/persentase. Maks 90 karakter.

KATA DILARANG: "mengalami", "terkait", "sejumlah", "perkembangan".

Berikut rekap berita kripto pada ${tanggalFormatted}:

${cryptoContext}

Total: ${cryptoArticles.length} berita kripto.

TUGAS:
1. JUDUL: 2-3 tema kripto dominan + angka harga/volume.
2. NARASI: 3-5 paragraf, tiap paragraf = 1 tema (harga, regulasi, DeFi, dll). Angka harga, volume, dampak konkret.

Format PERSIS:
JUDUL: [judul]
[Paragraf 1]

[dst...]`;

        const aiCryptoText = await callAI(cryptoPrompt, 1000);
        let cryptoTitle = `Rekap Kripto ${tanggalFormatted}`;
        let cryptoSummary = cryptoArticles.map(a => `${a.title} (${a.source})`).join(". ");

        if (aiCryptoText) {
          const parsed = cleanAIOutput(aiCryptoText);
          if (parsed.title) cryptoTitle = parsed.title;
          if (parsed.body) cryptoSummary = parsed.body;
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
        idsToDelete.push(...cryptoIds);

        results.push({ type: "crypto", articles_archived: cryptoArticles.length });
      } else {
        results.push({ type: "crypto", message: "No crypto articles found" });
      }
    } else {
      results.push({ type: "crypto", message: "Already exists" });
    }

    // =========================================================
    // 4. HAPUS ARTIKEL SETELAH SEMUA RINGKASAN SELESAI
    // =========================================================
    if (idsToDelete.length > 0) {
      // Delete in batches of 100 to avoid query size limits
      for (let i = 0; i < idsToDelete.length; i += 100) {
        const batch = idsToDelete.slice(i, i + 100);
        await supabase.from("news").delete().in("id", batch);
      }
      results.push({ type: "bulk_delete", deleted: idsToDelete.length });
    }

    // =========================================================
    // 5. CLEANUP AMAN — hapus artikel lama yang sudah punya arsip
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
