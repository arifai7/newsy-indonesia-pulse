import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function getAIConfig(): { url: string; headers: Record<string, string>; model: string } | null {
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (geminiKey) {
    return {
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      headers: { Authorization: `Bearer ${geminiKey}`, "Content-Type": "application/json" },
      model: "gemini-2.5-flash-lite",
    };
  }
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  if (lovableKey) {
    return {
      url: "https://ai.gateway.lovable.dev/v1/chat/completions",
      headers: { Authorization: `Bearer ${lovableKey}`, "Content-Type": "application/json" },
      model: "google/gemini-2.5-flash-lite",
    };
  }
  return null;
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

    const ai = getAIConfig();
    if (!ai) {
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

    try {
      const aiRes = await fetch(ai.url, {
        method: "POST",
        headers: ai.headers,
        body: JSON.stringify({
          model: ai.model,
          messages: [{ role: "user", content: prompt }],
          max_tokens: 2000,
        }),
      });

      if (!aiRes.ok) {
        console.error(`AI translate failed: ${aiRes.status}`);
        // Fallback: kembalikan teks asli
        return new Response(JSON.stringify({
          translations: articles.map(a => ({ id: a.id, title: a.title, summary: a.summary || "" })),
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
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

      return new Response(JSON.stringify({ translations }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (aiErr) {
      console.error("AI translate error:", aiErr);
      return new Response(JSON.stringify({
        translations: articles.map(a => ({ id: a.id, title: a.title, summary: a.summary || "" })),
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
  } catch (err) {
    console.error("translate-news error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
