import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN");
    if (!TELEGRAM_BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN not configured");

    const { title, summary, time } = await req.json();

    if (!title || !summary) throw new Error("title and summary are required");

    // Format pesan Telegram dengan MarkdownV2
    const escapeMd = (text: string) =>
      text.replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, "\\$&");

    const timeStr = time || new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    });

    const message = `📊 *${escapeMd(title)}*\n\n${escapeMd(summary)}\n\n🕐 ${escapeMd(timeStr)} WIB`;

    const telegramUrl = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;

    const telegramRes = await fetch(telegramUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: "@cryptojalanninjaku",
        text: message,
        parse_mode: "MarkdownV2",
      }),
    });

    const telegramData = await telegramRes.json();

    if (!telegramRes.ok) {
      throw new Error(`Telegram API error ${telegramRes.status}: ${JSON.stringify(telegramData)}`);
    }

    return new Response(JSON.stringify({ success: true, message_id: telegramData.result?.message_id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (e) {
    console.error("send-to-telegram error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
