const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PROMPT = "Balas hanya dengan satu kata: OK";

async function timed<T>(fn: () => Promise<T>) {
  const t = Date.now();
  try {
    const out = await fn();
    return { ...(out as object), ms: Date.now() - t };
  } catch (e) {
    return { ok: false, error: String(e), ms: Date.now() - t };
  }
}

async function testOpenAICompatible(url: string, key: string, model: string, authHeader = "Bearer") {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `${authHeader} ${key}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: PROMPT }],
      max_tokens: 10,
    }),
  });
  const text = await res.text();
  return {
    ok: res.ok,
    status: res.status,
    reply: res.ok ? (JSON.parse(text)?.choices?.[0]?.message?.content ?? "").slice(0, 60) : undefined,
    error: res.ok ? undefined : text.slice(0, 300),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  const deepseekKey = Deno.env.get("DEEPSEEK_API_KEY");
  const byteplusKey = Deno.env.get("BYTEPLUS_API_KEY");

  const results: Record<string, unknown> = {};

  results.lovable = lovableKey
    ? await timed(() =>
        testOpenAICompatible(
          "https://ai.gateway.lovable.dev/v1/chat/completions",
          lovableKey,
          "google/gemini-2.5-flash-lite",
        ),
      )
    : { ok: false, error: "key missing" };

  results.gemini = geminiKey
    ? await timed(async () => {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: [{ parts: [{ text: PROMPT }] }] }),
          },
        );
        const text = await res.text();
        return {
          ok: res.ok,
          status: res.status,
          reply: res.ok
            ? (JSON.parse(text)?.candidates?.[0]?.content?.parts?.[0]?.text ?? "").slice(0, 60)
            : undefined,
          error: res.ok ? undefined : text.slice(0, 300),
        };
      })
    : { ok: false, error: "key missing" };

  results.deepseek = deepseekKey
    ? await timed(() =>
        testOpenAICompatible("https://api.deepseek.com/chat/completions", deepseekKey, "deepseek-chat"),
      )
    : { ok: false, error: "key missing" };

  results.byteplus = byteplusKey
    ? await timed(() =>
        testOpenAICompatible(
          "https://ark.ap-southeast.bytepluses.com/api/v3/chat/completions",
          byteplusKey,
          "deepseek-v3-241226",
        ),
      )
    : { ok: false, error: "key missing" };

  results.mymemory = await timed(async () => {
    const res = await fetch(
      "https://api.mymemory.translated.net/get?q=hello%20world&langpair=en|id",
    );
    const j = await res.json();
    return { ok: res.ok, status: res.status, reply: j?.responseData?.translatedText };
  });

  return new Response(JSON.stringify(results, null, 2), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
