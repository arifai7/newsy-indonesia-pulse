import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { articles } = await req.json() as {
      articles: Array<{ id: string; title: string; summary: string | null }>;
    };

    if (!articles || articles.length === 0) {
      return new Response(JSON.stringify({ translations: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const providers = getAllAIProviders();
    if (providers.length === 0) {
      return new Response(JSON.stringify({
        translations: articles.map(a => ({ id: a.id, title: a.title, summary: a.summary || "" })),
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const input = articles.map((a, i) =>
      `[${i}] TITLE: ${a.title}\nSUMMARY: ${a.summary || ""}`
    ).join("\n---\n");

    const prompt = `You are a financial news translator. Translate the following Indonesian financial news articles to English.

Return ONLY a valid JSON array with one object per article in this exact format:
[{"id":"<original_id>","title":"<translated title>","summary":"<translated summary>"},...]

Keep financial terms, company names, and ticker symbols as-is. Keep bullet points (•) if present in summaries.

Articles:
${input}

IDs in order: ${articles.map(a => a.id).join(", ")}`;

    // Try each provider with automatic fallback on 402/429/error
    for (const provider of providers) {
      try {
        const aiRes = await fetch(provider.url, {
          method: "POST",
          headers: provider.headers,
          body: JSON.stringify({
            model: provider.model,
            messages: [{ role: "user", content: prompt }],
            max_tokens: 2000,
          }),
        });

        if (aiRes.status === 402 || aiRes.status === 429) {
          console.warn(`${provider.name} returned ${aiRes.status} for translate, trying next...`);
          await aiRes.text();
          continue; // Try next provider
        }

        if (!aiRes.ok) {
          console.error(`${provider.name} translate failed: ${aiRes.status}`);
          await aiRes.text();
          continue; // Try next provider
        }

        const aiData = await aiRes.json();
        const output = aiData.choices[0].message.content.trim();
        const clean = output.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
        let translations: Array<{ id: string; title: string; summary: string }> = [];

        try {
          translations = JSON.parse(clean);
        } catch {
          translations = articles.map(a => ({
            id: a.id,
            title: a.title,
            summary: a.summary || "",
          }));
        }

        console.log(`Translate succeeded via ${provider.name}`);
        return new Response(JSON.stringify({ translations }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (aiErr) {
        console.error(`${provider.name} translate error:`, aiErr);
        continue; // Try next provider
      }
    }

    // All providers failed — return original text
    return new Response(JSON.stringify({
      translations: articles.map(a => ({ id: a.id, title: a.title, summary: a.summary || "" })),
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("translate-news error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
