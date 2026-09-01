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

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const since = new Date(Date.now() - 6 * 60 * 1000).toISOString();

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

    if (!hasDomestic && !hasGlobal) {
      return new Response(JSON.stringify({
        success: true,
        message: "Not enough articles for digest",
        domestic: domesticArticles?.length ?? 0,
        global: globalArticles?.length ?? 0,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Helper: try all AI providers with automatic fallback on 402/429/error
    // Clean AI output: strip bold/italic markdown and conversational preamble
    function cleanAIOutput(text: string): string {
      return text
        .replace(/\*\*([^*]+)\*\*/g, "$1")  // remove **bold**
        .replace(/\*([^*]+)\*/g, "$1")       // remove *italic*
        .replace(/^[^•\n]*(?:Tentu(?:\s+saja)?|Baik|Oke|Ini\s+(?:adalah\s+)?(?:draf|ringkasan|kilasan)|Berikut(?:\s+ini)?\s+(?:adalah\s+)?(?:draf|ringkasan|kilasan)|Saya\s+(?:will|akan)|Sebagai\s+Editor|Dengan\s+standar|Disajikan\s+dengan|ini\s+\w+\s+Anda|disajikan dengan standar)[^\n]*\n?/gim, "")
        .replace(/^[\s\S]*?(•)/m, "•")       // remove everything before first bullet
        .replace(/^[•\s]*[-–—]\s*$/gm, "")   // remove standalone dashes
        .replace(/\n{3,}/g, "\n\n")          // collapse multiple newlines
        .trim();
    }

    async function callAI(prompt: string, maxTokens = 500): Promise<string | null> {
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
              console.warn(`${provider.name} returned 402, trying next provider...`);
              await res.text();
              break;
            }
            if (res.status === 429) {
              const backoff = Math.pow(2, attempt + 1) * 2000;
              console.warn(`${provider.name} rate limited, waiting ${backoff / 1000}s`);
              await res.text();
              if (attempt < MAX_RETRIES) { await delay(backoff); continue; }
              break;
            }
            if (!res.ok) {
              console.error(`${provider.name} digest error: ${res.status}`);
              await res.text();
              break;
            }
            const data = await res.json();
            console.log(`Digest AI succeeded via ${provider.name}`);
            return data.choices[0].message.content.trim();
          } catch (err) {
            console.error(`${provider.name} digest fetch error:`, err);
            break;
          }
        }
      }
      return null;
    }

    let domesticSummary = "";
    let globalSummary = "";
    let combinedTitle = "";

    if (hasDomestic) {
      const domesticContext = domesticArticles!.map((a, i) =>
        `[${i + 1}] ${a.source}: ${a.title}\n${a.summary || a.raw_content?.slice(0, 300) || ""}`
      ).join("\n\n");

      const domPrompt = `Kamu adalah EDITOR SENIOR redaksi ekonomi terkemuka Indonesia. Berikut ${domesticArticles!.length} berita ekonomi domestik terbaru:

${domesticContext}

Buat 1 poin per berita (maks 5 poin). ATURAN KETAT:
- Setiap poin MAKSIMAL 2 kalimat pendek. Ringkas tapi komprehensif.
- Sebutkan fakta konkret (angka, pelaku, dampak) secukupnya.
- DILARANG pakai format bold (**), italic, atau markdown apapun.
- DILARANG menulis kalimat pengantar, penutup, atau komentar.
- Sertakan nama sumber dalam kurung di akhir poin, setelah titik. Contoh: (CNBC Indonesia)
- Langsung mulai dari bullet point pertama.

Contoh format yang benar:
• Industri otomotif domestik khawatir impor pikap India ancam eksistensi produsen lokal. (CNBC Indonesia)
• Agrinas klaim impor pikap India hemat anggaran Rp 46,5 triliun dibanding produksi lokal. (Katadata)`;

      const aiResult = await callAI(domPrompt);
      if (aiResult) {
        domesticSummary = cleanAIOutput(aiResult);
      } else {
        // Fallback: gabungkan summary artikel mentah
        domesticSummary = domesticArticles!.map(a =>
          `• ${a.title} (${a.source})`
        ).join("\n");
      }
    }

    if (hasGlobal) {
      const globalContext = globalArticles!.map((a, i) =>
        `[${i + 1}] ${a.source}: ${a.title}\n${a.summary || a.raw_content?.slice(0, 300) || ""}`
      ).join("\n\n");

      const globPrompt = `Kamu adalah EDITOR SENIOR redaksi ekonomi global terkemuka. Berikut ${globalArticles!.length} berita ekonomi internasional terbaru:

${globalContext}

Buat 1 poin per berita (maks 5 poin). ATURAN KETAT:
- Setiap poin MAKSIMAL 2 kalimat pendek. Ringkas tapi komprehensif.
- Sebutkan fakta konkret (angka, indeks, keputusan bank sentral) secukupnya.
- DILARANG pakai format bold (**), italic, atau markdown apapun.
- DILARANG menulis kalimat pengantar, penutup, analisis tambahan, atau poin "dampak ke Indonesia".
- Sertakan nama sumber dalam kurung di akhir poin, setelah titik. Contoh: (Bloomberg)
- Langsung mulai dari bullet point pertama.

Contoh format yang benar:
• Stripe meroket ke valuasi $159 miliar, didorong volume transaksi mendekati $2 triliun. (Bloomberg)
• Bank Sentral Hongaria pangkas suku bunga 0,75% menjadi 5,5%, pertama dalam 1,5 tahun. (Bloomberg)`;

      const aiResult = await callAI(globPrompt);
      if (aiResult) {
        globalSummary = cleanAIOutput(aiResult);
      } else {
        globalSummary = globalArticles!.map(a =>
          `• ${a.title} (${a.source})`
        ).join("\n");
      }
    }

    // Buat judul
    const titleSources: string[] = [];
    if (hasDomestic) titleSources.push("Domestik");
    if (hasGlobal) titleSources.push("Global");

    const titlePrompt = `Berikan satu judul ringkas dalam Bahasa Indonesia (maks 80 karakter) untuk kilasan berita ${titleSources.join(" & ")} berikut:
${hasDomestic ? `\nDomestik:\n${domesticSummary.slice(0, 300)}` : ""}
${hasGlobal ? `\nGlobal:\n${globalSummary.slice(0, 300)}` : ""}

Hanya tulis judulnya saja, tanpa tanda kutip.`;

    const titleResult = await callAI(titlePrompt, 100);
    combinedTitle = titleResult?.replace(/^["']|["']$/g, "") || `Kilasan ${titleSources.join(" & ")} Terkini`;

    const finalSections: string[] = [];
    if (hasDomestic && domesticSummary) finalSections.push(`__DOMESTIK__\n${domesticSummary}`);
    if (hasGlobal && globalSummary) finalSections.push(`__GLOBAL__\n${globalSummary}`);
    const finalSummary = finalSections.join("\n\n");

    if (!domesticSummary && !globalSummary) {
      return new Response(JSON.stringify({ success: true, message: "No summary content" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const allArticles = [...(domesticArticles || []), ...(globalArticles || [])];
    const uniqueSources = [...new Set(allArticles.map(a => a.source))].join(", ");
    const totalCount = allArticles.length;

    const categoryCounts: Record<string, number> = {};
    allArticles.forEach(a => { categoryCounts[a.category] = (categoryCounts[a.category] || 0) + 1; });
    const dominantCategory = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "Makro";

    const digestIsGlobal = !hasDomestic && hasGlobal;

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

    const allIds = allArticles.map(a => a.id);
    if (allIds.length > 0) {
      await supabase.from("news").update({ digested_at: new Date().toISOString() }).in("id", allIds);
    }

    // Telegram (fire-and-forget)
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
