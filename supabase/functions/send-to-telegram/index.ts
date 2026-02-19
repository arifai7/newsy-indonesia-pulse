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

    const { title, summary } = await req.json();

    if (!title || !summary) throw new Error("title and summary are required");

    // Format pesan Telegram — hapus marker section, gunakan spasi antar baris, tanpa jam
    const escapeMd = (text: string) =>
      text.replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, "\\$&");

    // Proses summary: hapus marker, pisahkan section, format dengan baris kosong antar poin
    const formatSection = (text: string): string => {
      const lines = text.split("\n").map(l => l.trim()).filter(l => l.length > 0);
      return lines.map(line => {
        // Hapus bullet di awal jika ada
        let clean = line.replace(/^[•\-]\s*/, "");
        // Gabungkan sumber ganda "(Sumber1), (Sumber2)" → "(Sumber1, Sumber2)"
        clean = clean.replace(/\(([^)]+)\),\s*\(([^)]+)\)/g, '($1, $2)');
        // Lakukan berulang untuk >2 sumber (misal hasilnya masih ada pasangan)
        clean = clean.replace(/\(([^)]+)\),\s*\(([^)]+)\)/g, '($1, $2)');
        // Pindahkan (Sumber) agar setelah titik: "kalimat (Sumber)." → "kalimat. (Sumber)"
        clean = clean.replace(/\s+(\([^)]+\))\s*\.$/, '. $1');
        // Pastikan kalimat diakhiri titik sebelum (Sumber) jika belum ada titik
        clean = clean.replace(/([^.])\s+(\([^)]+\))$/, '$1. $2');
        return escapeMd(clean);
      }).join("\n\n");
    };

    let bodyText = "";
    const hasDomestic = summary.includes("__DOMESTIK__");
    const hasGlobal = summary.includes("__GLOBAL__");
    const isCombined = hasDomestic && hasGlobal;

    if (hasDomestic || hasGlobal) {
      const parts: string[] = [];
      if (hasDomestic) {
        const match = summary.match(/__DOMESTIK__\n([\s\S]*?)(?=__GLOBAL__|$)/);
        if (match) {
          const content = formatSection(match[1].trim());
          // Hanya tampilkan label jika ada kedua seksi
          parts.push(isCombined ? `🇮🇩 *${escapeMd("Intisari Domestik")}*\n\n${content}` : content);
        }
      }
      if (hasGlobal) {
        const match = summary.match(/__GLOBAL__\n([\s\S]*?)$/);
        if (match) {
          const content = formatSection(match[1].trim());
          // Hanya tampilkan label jika ada kedua seksi
          parts.push(isCombined ? `🌐 *${escapeMd("Intisari Global")}*\n\n${content}` : content);
        }
      }
      bodyText = parts.join("\n\n\\-\\-\\-\n\n");
    } else {
      bodyText = formatSection(summary);
    }

    const message = `📊 *${escapeMd(title)}*\n\n${bodyText}`;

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
