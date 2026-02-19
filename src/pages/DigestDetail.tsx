import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Bitcoin, TrendingUp, ArrowLeft, Copy, Check, Layers, Globe } from "lucide-react";
import { ShareMenu } from "@/components/ShareMenu";
import { formatDistanceToNow } from "date-fns";
import { id as localeId } from "date-fns/locale";
import logoIcon from "@/assets/logo-icon.png";

interface DigestItem {
  id: string;
  title: string;
  summary: string | null;
  published_at: string;
  is_crypto: boolean;
  source: string;
  category: string;
}

const BASE_URL = "https://bacaekonomi.com";

// Strip kalimat pengantar redundan
function stripIntroSentence(text: string): string {
  return text
    .replace(/^Berikut (adalah |ini |)ringkasan[^:\n]*[:\n]+/i, "")
    .replace(/^Berikut [^:\n]*berita[^:\n]*[:\n]+/i, "")
    .replace(/^(Berikut|Ini|Di bawah ini)[^•\n]*?\n/i, "")
    .trim();
}

// Gabungkan sumber ganda dan pindahkan ke posisi setelah titik
function fixSourcePosition(line: string): string {
  let result = line;
  // Gabungkan "(Sumber1), (Sumber2)" → "(Sumber1, Sumber2)"
  while (/\(([^)]+)\),\s*\(([^)]+)\)/.test(result)) {
    result = result.replace(/\(([^)]+)\),\s*\(([^)]+)\)/g, '($1, $2)');
  }
  // Pindahkan (Sumber) setelah titik jika sebelumnya masuk dalam kalimat
  result = result.replace(/\s+(\([^)]+\))\s*\.$/, '. $1').replace(/\s+(\([^)]+\))$/, ' $1');
  return result;
}

function SectionLines({ text }: { text: string }) {
  const cleaned = stripIntroSentence(text);
  const lines = cleaned.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  return (
    <div className="space-y-3">
      {lines.map((line, i) => {
        const fixed = fixSourcePosition(line);
        const bullet = fixed.startsWith("•") || fixed.startsWith("-") ? fixed : `• ${fixed}`;
        return (
          <p key={i} className="text-base text-foreground/90 leading-relaxed">
            {bullet}
          </p>
        );
      })}
    </div>
  );
}

export default function DigestDetail() {
  const { id } = useParams<{ id: string }>();
  const [item, setItem] = useState<DigestItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!id) return;
    supabase
      .from("news")
      .select("id, title, summary, published_at, is_crypto, source, category")
      .eq("id", id)
      .eq("is_digest", true)
      .single()
      .then(({ data }) => {
        setItem(data ?? null);
        setLoading(false);
      });
  }, [id]);

  const handleCopy = () => {
    if (!item) return;
    navigator.clipboard.writeText(`${item.title}\n\n${item.summary}\n\nBaca di: ${BASE_URL}/rangkuman/${item.id}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Parse sections
  const parsedSections = (() => {
    if (!item?.summary) return null;
    const summary = item.summary;
    const hasDomesticMarker = summary.includes("__DOMESTIK__");
    const hasGlobalMarker = summary.includes("__GLOBAL__");

    // Kombinasi Domestik + Global
    if (hasDomesticMarker && hasGlobalMarker) {
      const domesticMatch = summary.match(/__DOMESTIK__\n([\s\S]*?)(?=__GLOBAL__|$)/);
      const globalMatch = summary.match(/__GLOBAL__\n([\s\S]*?)$/);
      const domestic = domesticMatch ? domesticMatch[1].trim() : null;
      const global = globalMatch ? globalMatch[1].trim() : null;
      if (domestic && global) return { domestic, global };
    }

    // Hanya Domestik
    if (hasDomesticMarker && !hasGlobalMarker) {
      const match = summary.match(/__DOMESTIK__\n([\s\S]*?)$/);
      const content = match ? match[1].trim() : null;
      if (content) return { domestic: content, global: null };
    }

    // Hanya Global
    if (hasGlobalMarker && !hasDomesticMarker) {
      const match = summary.match(/__GLOBAL__\n([\s\S]*?)$/);
      const content = match ? match[1].trim() : null;
      if (content) return { domestic: null, global: content };
    }

    return null;
  })();

  // Fallback: plain lines jika tidak ada section markers sama sekali
  const summaryLines = item?.summary && !parsedSections
    ? item.summary.split("\n").map((l) => l.trim()).filter((l) => l.length > 0)
    : [];

  const shareUrl = item ? `${BASE_URL}/rangkuman/${item.id}` : BASE_URL;
  const publishedAt = item ? new Date(item.published_at) : null;
  const relativeTime = publishedAt
    ? formatDistanceToNow(publishedAt, { addSuffix: true, locale: localeId })
    : "";
  const timeLabel = publishedAt
    ? publishedAt.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }) + " WIB"
    : "";

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="max-w-2xl mx-auto px-3 sm:px-4 h-14 flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft size={18} />
            <span className="text-sm font-medium">Kembali</span>
          </Link>
          <div className="flex-1" />
          <Link to="/" className="flex items-center gap-2">
            <img src={logoIcon} alt="Baca Ekonomi" className="h-6 w-6" />
            <span className="font-mono text-sm font-bold text-foreground hidden sm:block">bacaekonomi.com</span>
          </Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-3 sm:px-4 py-8">
        {loading && (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <div className="h-8 w-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-muted-foreground font-mono">Memuat rangkuman...</p>
          </div>
        )}

        {!loading && !item && (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <Layers size={32} className="text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">Rangkuman tidak ditemukan</p>
            <Link to="/" className="text-sm text-primary hover:underline">Kembali ke beranda</Link>
          </div>
        )}

        {!loading && item && (
          <article>
            {/* Category label */}
            <div className="flex items-center gap-2 mb-4">
              <span className="flex items-center gap-1.5 text-[11px] font-mono px-2 py-1 rounded-full border">
                <Layers size={11} className="text-primary" />
                <span className="text-primary font-semibold uppercase tracking-wider">Rangkuman</span>
              </span>
              {item.is_crypto ? (
                <span className="flex items-center gap-1 text-[11px] font-mono px-2 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  <Bitcoin size={10} /> Kripto
                </span>
              ) : parsedSections ? (
                // Tag berdasarkan konten aktual yang berhasil di-parse
                <div className="flex items-center gap-1.5">
                  {parsedSections.domestic && (
                    <span className="flex items-center gap-1 text-[11px] font-mono px-2 py-1 rounded-full bg-primary/8 text-primary/70 border border-primary/20">
                      <TrendingUp size={10} /> Domestik
                    </span>
                  )}
                  {parsedSections.global && (
                    <span className="flex items-center gap-1 text-[11px] font-mono px-2 py-1 rounded-full bg-secondary text-muted-foreground border border-border">
                      <Globe size={10} /> Global
                    </span>
                  )}
                </div>
              ) : (
                // Fallback: summary tanpa marker → gunakan is_global dari DB
                <span className="flex items-center gap-1 text-[11px] font-mono px-2 py-1 rounded-full bg-primary/8 text-primary/70 border border-primary/20">
                  <TrendingUp size={10} /> Ekonomi RI
                </span>
              )}
            </div>

            {/* Title */}
            <h1 className="text-xl sm:text-2xl font-bold leading-snug text-foreground mb-3">
              {item.title}
            </h1>

            {/* Meta */}
            <div className="flex items-center gap-2 text-sm text-muted-foreground mb-6 flex-wrap">
              <span className="font-mono">{timeLabel}</span>
              <span className="text-muted-foreground/40">·</span>
              <span>{relativeTime}</span>
            </div>

            {/* Divider */}
            <div className="border-t border-border mb-6" />

            {/* Summary */}
            {parsedSections ? (
              <div className="space-y-6 mb-8">
                {parsedSections.domestic && (
                  <div>
                    {/* Label hanya muncul saat KEDUA seksi ada */}
                    {parsedSections.domestic && parsedSections.global && (
                      <div className="flex items-center gap-1.5 mb-3">
                        <span className="text-[12px] font-mono font-semibold text-foreground/70 flex items-center gap-1.5">
                          🇮🇩 Intisari Domestik
                        </span>
                      </div>
                    )}
                    <SectionLines text={parsedSections.domestic} />
                  </div>
                )}
                {parsedSections.domestic && parsedSections.global && (
                  <div className="border-t border-border/40" />
                )}
                {parsedSections.global && (
                  <div>
                    {/* Label hanya muncul saat KEDUA seksi ada */}
                    {parsedSections.domestic && parsedSections.global && (
                      <div className="flex items-center gap-1.5 mb-3">
                        <span className="text-[12px] font-mono font-semibold text-foreground/70 flex items-center gap-1.5">
                          🌐 Intisari Global
                        </span>
                      </div>
                    )}
                    <SectionLines text={parsedSections.global} />
                  </div>
                )}
              </div>
            ) : summaryLines.length > 0 ? (
              <div className="space-y-4 mb-8">
                {summaryLines.map((line, i) => {
                  const fixed = fixSourcePosition(line);
                  return (
                    <p key={i} className="text-base text-foreground/90 leading-relaxed">
                      {fixed.startsWith("•") || fixed.startsWith("-") ? fixed : `• ${fixed}`}
                    </p>
                  );
                })}
              </div>
            ) : null}

            {/* Divider */}
            <div className="border-t border-border mb-6" />

            {/* Actions */}
            <div className="flex items-center gap-2">
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm border border-border text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
              >
                {copied ? <Check size={14} className="text-primary" /> : <Copy size={14} />}
                {copied ? "Disalin!" : "Salin Ringkasan"}
              </button>
              <ShareMenu title={item.title} url={shareUrl} />
            </div>

            {/* Back link */}
            <div className="mt-10 pt-6 border-t border-border text-center">
              <Link to="/" className="text-sm text-muted-foreground hover:text-primary transition-colors">
                ← Lihat semua berita di <span className="font-mono">bacaekonomi.com</span>
              </Link>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
