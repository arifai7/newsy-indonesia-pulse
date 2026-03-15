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
      model: "google/gemini-2.5-flash",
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

async function callAIWithFallback(prompt: string, maxTokens: number): Promise<string | null> {
  const providers = getAllAIProviders();
  if (providers.length === 0) return null;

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
          await res.text();
          break;
        }
        if (res.status === 429) {
          const backoff = Math.pow(2, attempt + 1) * 5000;
          console.warn(`${provider.name} rate limited, waiting ${backoff / 1000}s`);
          await res.text();
          if (attempt < MAX_RETRIES) { await delay(backoff); continue; }
          break;
        }
        if (!res.ok) {
          console.error(`${provider.name} error: ${res.status}`);
          await res.text();
          break;
        }
        const data = await res.json();
        console.log(`Rewrite AI succeeded via ${provider.name}`);
        return data.choices[0].message.content.trim();
      } catch (err) {
        console.error(`${provider.name} error:`, err);
        break;
      }
    }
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
      const looksLikeList = (a.summary.match(/\(/g) || []).length > 5;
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

      const prompt = `Kamu adalah EDITOR SENIOR di redaksi berita ${typeLabel} terkemuka. Berikut adalah daftar judul berita mentah dari tanggal ${archive.summary_date}:

${archive.summary.slice(0, 4000)}

TUGAS (sebagai editor senior):
1. Buat JUDUL ringkasan harian yang INFORMATIF dan SPESIFIK (maks 90 karakter). Judul harus menggambarkan 2-3 tema dominan hari itu.
   - Contoh BAGUS: "IHSG Melemah 1,2%, Rupiah Stabil, BI Tahan Suku Bunga 6,25%"
   - Contoh BURUK: "Rekap Berita Domestik Hari Ini" (terlalu generik, JANGAN buat judul seperti ini)
2. Tulis ulang menjadi NARASI editorial 4-6 paragraf. Setiap paragraf membahas SATU TEMA (kebijakan fiskal, pasar saham, komoditas, geopolitik, dll). Sebutkan angka/data konkret. Tulis seperti kolom editorial jurnalis senior yang informatif dan mengalir. JANGAN hanya menyusun ulang daftar judul.

Format output HARUS PERSIS:
JUDUL: [judul di sini]
[Paragraf 1 - tema dominan]

[Paragraf 2 - tema kedua]

[dst...]`;

      try {
        const aiText = await callAIWithFallback(prompt, 1500);

        if (!aiText) {
          results.push({ id: archive.id, date: archive.summary_date, type: archive.type, status: "ai_failed" });
          continue;
        }

        // Strip AI preamble (e.g. "Baik, sebagai Editor Senior..." or "Tentu, ini draf...")
        let cleanText = aiText;
        // Remove everything before "JUDUL:" if there's preamble
        const judulIdx = cleanText.indexOf("JUDUL:");
        if (judulIdx > 0) {
          cleanText = cleanText.substring(judulIdx);
        }
        // Remove markdown artifacts
        cleanText = cleanText.replace(/---\n?/g, "").replace(/\*\*/g, "").trim();

        const titleMatch = cleanText.match(/JUDUL:\s*(.+)/);
        const newTitle = titleMatch ? titleMatch[1].trim().replace(/\*+$/g, "") : archive.title;
        const newSummary = cleanText.replace(/JUDUL:.*\n?/, "").trim();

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

        // Delay between rewrites to respect rate limits
        await delay(3000);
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
