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

    const { data: globalArticles, error: globErr } = await supabase
      .from("news")
      .select("*")
      .eq("is_digest", false)
      .eq("is_crypto", false)
      .eq("is_global" as never, true)
      .is("digested_at", null)
      .gte("created_at", since)
      .order("created_at", { ascending: true });

    if (globErr) throw globErr;

    if (!globalArticles || globalArticles.length < 2) {
      return new Response(JSON.stringify({
        success: true,
        message: "Not enough global articles for digest",
        global: globalArticles?.length ?? 0,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    function cleanAIOutput(text: string): string {
      return text
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/\*([^*]+)\*/g, "$1")
        .replace(/^[\s\S]*?(•)/m, "•")
        .replace(/^[•\s]*[-\u2013\u2014]\s*$/gm, "")
        .replace(/\n{3,}/g, "\n\n")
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
            if (res.status === 402) { console.warn(`${provider.name} 402, next...`); await res.text(); break; }
            if (res.status === 429) {
              const backoff = Math.pow(2, attempt + 1) * 2000;
              await res.text();
              if (attempt < MAX_RETRIES) { await delay(backoff); continue; }
              break;
            }
            if (!res.ok) { console.error(`${provider.name} error: ${res.status}`); await res.text(); break; }
            const data = await res.json();
            console.log(`Digest AI succeeded via ${provider.name}`);
            return data.choices[0].message.content.trim();
          } catch (err) {
            console.error(`${provider.name} fetch error:`, err); break;
          }
        }
      }
      return null;
    }

    const globalContext = globalArticles.map((a, i) =>
      `[${i + 1}] ${a.source}: ${a.title}\n${a.summary || a.raw_content?.slice(0, 300) || ""}`
    ).join("\n\n");

    const globPrompt = `Kamu adalah EDITOR KEPALA Bloomberg/Reuters versi Indonesia. Standar penulisan: Bloomberg Terminal headlines + Financial Times editorial depth.\n\nBerikut ${globalArticles.length} berita ekonomi internasional terbaru:\n\n${globalContext}\n\nBuat 1 poin per berita (maks 5 poin). ATURAN KETAT:\n- Setiap poin MAKSIMAL 2 kalimat pendek. Ringkas tapi komprehensif.\n- Sebutkan fakta konkret (angka, indeks, keputusan bank sentral) secukupnya.\n- DILARANG pakai format bold (**), italic, atau markdown apapun.\n- DILARANG menulis kalimat pengantar, penutup, atau analisis tambahan.\n- Sertakan nama sumber dalam kurung di akhir poin, setelah titik. Contoh: (Bloomberg)\n- Langsung mulai dari bullet point pertama.`;

    const aiResult = await callAI(globPrompt);
    const globalSummary = aiResult
      ? cleanAIOutput(aiResult)
      : globalArticles.map(a => `• ${a.title} (${a.source})`).join("\n");

    const titlePrompt = `Berikan satu judul ringkas dalam Bahasa Indonesia (maks 80 karakter) untuk kilasan berita Global berikut:\n\n${globalSummary.slice(0, 300)}\n\nHanya tulis judulnya saja, tanpa tanda kutip.`;
    const titleResult = await callAI(titlePrompt, 100);
    const combinedTitle = titleResult?.replace(/^["']|["']$/g, "") || "Kilasan Global Terkini";

    const uniqueSources = [...new Set(globalArticles.map(a => a.source))].join(", ");

    const { error: insertError } = await supabase.from("news").insert({
      title: combinedTitle,
      summary: globalSummary,
      original_url: `https://digest-${Date.now()}`,
      source: `Kilasan · ${uniqueSources}`,
      category: "Global",
      published_at: new Date().toISOString(),
      is_digest: true,
      is_crypto: false,
      is_global: true,
      source_count: globalArticles.length,
      raw_content: globalArticles.map((a, i) => `[${i+1}] ${a.source}: ${a.title}`).join("\n"),
    } as Record<string, unknown>);

    if (insertError) throw insertError;

    await supabase.from("news").update({ digested_at: new Date().toISOString() }).in("id", globalArticles.map(a => a.id));

    const timeStr = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    fetch(`${supabaseUrl}/functions/v1/send-to-telegram`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseAnonKey}` },
      body: JSON.stringify({ title: combinedTitle, summary: globalSummary, time: timeStr }),
    }).catch((err) => console.error("Failed to send to Telegram:", err));

    return new Response(JSON.stringify({
      success: true,
      digest_created: true,
      global_articles: globalArticles.length,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (e) {
    console.error("create-digest error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
