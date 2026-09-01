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

// Clean AI output: strip bold/italic markdown and conversational preamble
function cleanAIOutput(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^.*?(JUDUL:|•)/m, "$1")  // remove preamble before JUDUL: or first bullet
    .replace(/^[^J•\n]*(?:Tentu(?:\s+saja)?|Baik|Oke|Ini\s+(?:adalah\s+)?(?:draf|ringkasan|kilasan)|Berikut(?:\s+ini)?\s+(?:adalah\s+)?(?:draf|ringkasan|kilasan)|Saya\s+(?:will|akan)|Sebagai\s+Editor|Dengan\s+standar|Disajikan\s+dengan|ini\s+\w+\s+Anda|disajikan dengan standar)[^\n]*\n?/gim, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function callAIWithFallback(prompt: string, maxTokens: number): Promise<string | null> {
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
          console.error(`${provider.name} error: ${res.status}`);
          await res.text();
          break;
        }
        const data = await res.json();
        console.log(`Crypto digest AI succeeded via ${provider.name}`);
        return data.choices[0].message.content.trim();
      } catch (err) {
        console.error(`${provider.name} fetch error:`, err);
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

    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: articles, error } = await supabase
      .from("news")
      .select("*")
      .eq("is_digest", false)
      .eq("is_crypto", true)
      .is("digested_at", null)
      .gte("created_at", since)
      .order("created_at", { ascending: true });

    if (error) throw error;

    if (!articles || articles.length < 2) {
      return new Response(JSON.stringify({ success: true, message: "Not enough crypto articles for digest", count: articles?.length ?? 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const articlesContext = articles.map((a, i) =>
      `[${i + 1}] ${a.source}: ${a.title}\n${a.summary?.slice(0, 250) || ""}`
    ).join("\n\n");

    const prompt = `Kamu adalah EDITOR SENIOR media kripto terkemuka Indonesia.

Berikut ${articles.length} berita kripto terbaru:

${articlesContext}

TUGAS: Buat kilasan kripto.

JUDUL: ringkas, informatif, maks 80 karakter, gambarkan TEMA UTAMA. JANGAN judul generik. Tanpa tanda kutip.

POIN-POIN: satu poin per berita. ATURAN KETAT:
- Setiap poin MAKSIMAL 2 kalimat pendek. Ringkas tapi komprehensif.
- Sebutkan fakta konkret (harga, persentase, nama proyek) secukupnya.
- DILARANG pakai format bold (**), italic, atau markdown apapun.
- DILARANG menulis kalimat pengantar seperti "Tentu", "Berikut", "Ini draf", dll.
- Sertakan nama sumber dalam kurung di akhir poin, setelah titik. Contoh: (CoinDesk)
- Langsung mulai dari "JUDUL:" tanpa basa-basi.

Contoh format yang benar:
JUDUL: BTC Rally ke $96K di Tengah Lonjakan Volume ETF
• Transaksi repo tokenisasi perdana berpotensi membebaskan aset $300 triliun untuk utilitas blockchain. (CoinDesk)
• Cipher Digital beralih dari mining BTC ke HPC, saham anjlok 10% karena EPS meleset estimasi. (CoinDesk)`;

    let digestTitle = `Kilasan ${articles.length} Berita Kripto`;
    let digestSummary = articles.map(a => `• ${a.title} (${a.source})`).join("\n");

    // Try AI with automatic provider fallback
    const aiResult = await callAIWithFallback(prompt, 800);
    if (aiResult) {
      const cleaned = cleanAIOutput(aiResult);
      const titleMatch = cleaned.match(/JUDUL:\s*(.+)/);
      if (titleMatch) digestTitle = titleMatch[1].trim();
      digestSummary = cleaned.replace(/JUDUL:.*\n?/, "").trim() || digestSummary;
    }

    const uniqueSources = [...new Set(articles.map(a => a.source))].join(", ");

    const { error: insertError } = await supabase.from("news").insert({
      title: digestTitle,
      summary: digestSummary,
      original_url: `https://crypto-digest-${Date.now()}`,
      source: `Kilasan Kripto · ${uniqueSources}`,
      category: "Kripto",
      published_at: new Date().toISOString(),
      is_digest: true,
      is_crypto: true,
      source_count: articles.length,
      raw_content: articlesContext,
    });

    if (insertError) throw insertError;

    const articleIds = articles.map(a => a.id);
    await supabase.from("news").update({ digested_at: new Date().toISOString() }).in("id", articleIds);

    // Telegram (fire-and-forget)
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    fetch(`${supabaseUrl}/functions/v1/send-to-telegram`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseAnonKey}` },
      body: JSON.stringify({ title: digestTitle, summary: digestSummary }),
    }).catch((err) => console.error("Failed to send crypto digest to Telegram:", err));

    return new Response(JSON.stringify({ success: true, digest_created: true, articles_grouped: articles.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("create-crypto-digest error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
