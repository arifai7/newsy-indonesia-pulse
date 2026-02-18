import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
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

    const session = new Supabase.ai.Session("google/gemini-2.5-flash-lite");

    // Build a compact batch prompt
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

    const output = await session.run(prompt, { stream: false }) as string;

    // Parse JSON from response (handle possible markdown code fences)
    const clean = output.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    let translations: Array<{ id: string; title: string; summary: string }> = [];

    try {
      translations = JSON.parse(clean);
    } catch {
      // Fallback: return originals if parsing fails
      translations = articles.map(a => ({
        id: a.id,
        title: a.title,
        summary: a.summary || "",
      }));
    }

    return new Response(JSON.stringify({ translations }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("translate-news error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
