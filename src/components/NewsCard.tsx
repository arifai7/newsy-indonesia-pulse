import { formatDistanceToNow, differenceInMinutes } from "date-fns";
import { id as localeId, enUS } from "date-fns/locale";
import { Bitcoin, Copy, Check, Layers, TrendingUp, Globe } from "lucide-react";
import { useState } from "react";
import { NewsItem } from "@/hooks/use-news";
import { CategoryBadge } from "./CategoryBadge";
import { SourceTag } from "./SourceTag";
import { ShareMenu } from "./ShareMenu";
import { useLang } from "@/contexts/LangContext";

interface NewsCardProps {
  item: NewsItem;
  isNew?: boolean;
}

// Strip kalimat pengantar yang redundan dari AI output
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
    <div className="space-y-1.5">
      {lines.map((line, i) => {
        const fixed = fixSourcePosition(line);
        return (
          <p key={i} className="text-sm text-muted-foreground leading-relaxed">
            {fixed.startsWith("•") || fixed.startsWith("-") ? fixed : `• ${fixed}`}
          </p>
        );
      })}
    </div>
  );
}

export function NewsCard({ item, isNew }: NewsCardProps) {
  const [copied, setCopied] = useState(false);
  const { t } = useLang();

  const title = item.title;
  const summary = item.summary;

  const publishedAt = new Date(item.published_at);
  const minutesOld = differenceInMinutes(new Date(), publishedAt);
  const isLive = minutesOld < 5;

  const timeLabel = publishedAt.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }) + " WIB";

  const dateLocale = t.dateLocale === "en" ? enUS : localeId;
  const relativeTime = formatDistanceToNow(publishedAt, { addSuffix: true, locale: dateLocale });

  const isDigest = item.is_digest === true;
  const isGlobal = (item as unknown as Record<string, unknown>).is_global === true;

  // Parse summary sections
  const parsedSections = (() => {
    if (!isDigest || !summary) return null;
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

  // Fallback: summary tanpa marker sama sekali
  const summaryLines = summary && !parsedSections
    ? summary.split("\n").map((l) => l.trim()).filter((l) => l.length > 0)
    : [];

  const handleCopy = () => {
    const text = `${title}\n\n${summary}\n\nSumber: ${item.source}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Untuk digest, share ke URL halaman detail rangkuman; untuk berita biasa, share ke artikel asli
  const shareUrl = isDigest
    ? `https://bacaekonomi.com/rangkuman/${item.id}`
    : item.original_url;

  return (
    <div className={`group relative flex gap-4 ${isNew ? "animate-slide-in-top" : "animate-fade-in"}`}>
      {/* Timeline dot and line */}
      <div className="flex flex-col items-center pt-1 shrink-0">
        <div className="relative">
          {isDigest ? (
            <span className="flex h-4 w-4 items-center justify-center rounded-sm bg-primary/20 border border-primary/40 mt-[-1px]">
              <Layers size={10} className="text-primary" />
            </span>
          ) : isLive ? (
            <span className="flex h-3.5 w-3.5">
              <span className="animate-ticker-pulse absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-primary"></span>
            </span>
          ) : (
            <span className="inline-flex h-3 w-3 rounded-full bg-border mt-0.5"></span>
          )}
        </div>
        <div className="w-px flex-1 mt-2 bg-gradient-to-b from-border/60 to-transparent min-h-8"></div>
      </div>

      {/* Card content */}
      <div className="flex-1 min-w-0 pb-7">
        {/* Header row */}
        <div className="flex items-center gap-2 mb-2 flex-wrap">
          {!isDigest && isLive ? (
            <span className="flex items-center gap-1 text-primary font-mono text-sm font-semibold uppercase tracking-wider">
              <span className="live-pulse inline-block h-2 w-2 rounded-full bg-primary"></span>
              {t.live}
            </span>
          ) : null}
          <span className="font-mono text-sm text-muted-foreground">{timeLabel}</span>
          <span className="text-muted-foreground/40 text-sm">·</span>
          <span className="text-sm text-muted-foreground/60">{relativeTime}</span>
          <CategoryBadge category={item.category} />
        </div>

        {/* Card box */}
        <div className={`rounded-lg border bg-card hover:bg-surface-elevated transition-all duration-200 overflow-hidden ${
          isDigest
            ? "border-primary/30 bg-primary/[0.02] hover:border-primary/50"
            : "border-border hover:border-border/80"
        }`}>
          {/* Title */}
          <div className="px-4 pt-4 pb-3">
            <h2 className="text-base font-semibold leading-snug text-foreground group-hover:text-primary transition-colors">
              {title}
            </h2>
          </div>

          {/* Divider */}
          <div className="mx-4 border-t border-border/50"></div>

          {/* Summary: combined digest with Domestik + Global sections */}
          {parsedSections ? (
            <div className="px-4 py-3 space-y-4">
              {parsedSections.domestic && (
                <div>
                  {/* Label hanya muncul saat KEDUA seksi ada */}
                  {parsedSections.domestic && parsedSections.global && (
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="text-[11px] font-mono font-semibold text-foreground/70 flex items-center gap-1">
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
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="text-[11px] font-mono font-semibold text-foreground/70 flex items-center gap-1">
                        🌐 Intisari Global
                      </span>
                    </div>
                  )}
                  <SectionLines text={parsedSections.global} />
                </div>
              )}
            </div>
          ) : summaryLines.length > 0 ? (
            <div className="px-4 py-3 space-y-2">
              {summaryLines.map((line, i) => (
                <p key={i} className="text-sm text-muted-foreground leading-relaxed">
                  {line.startsWith("•") || line.startsWith("-") ? line : `• ${line}`}
                </p>
              ))}
            </div>
          ) : null}

          {/* Footer */}
          <div className="px-4 pb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
              {isDigest ? (
                item.is_crypto ? (
                  <span className="flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-primary/10 text-primary/70 border border-primary/20 shrink-0">
                    <Bitcoin size={9} /> Kripto
                  </span>
                ) : parsedSections ? (
                  // Tag berdasarkan konten aktual yang berhasil di-parse
                  <div className="flex items-center gap-1 flex-wrap">
                    {parsedSections.domestic && (
                      <span className="flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-primary/8 text-primary/60 border border-primary/15 shrink-0">
                        <TrendingUp size={9} /> Domestik
                      </span>
                    )}
                    {parsedSections.global && (
                      <span className="flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border shrink-0">
                        <Globe size={9} /> Global
                      </span>
                    )}
                  </div>
                ) : isGlobal ? (
                  // Fallback: summary tanpa marker → gunakan kolom is_global dari DB
                  <span className="flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border shrink-0">
                    <Globe size={9} /> Global
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-primary/8 text-primary/60 border border-primary/15 shrink-0">
                    <TrendingUp size={9} /> Domestik
                  </span>
                )
              ) : (
                <SourceTag source={item.source} url={item.original_url} />
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-sm text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                title={t.copy}
              >
                {copied ? <Check size={13} className="text-primary" /> : <Copy size={13} />}
                {copied ? t.copied : t.copy}
              </button>
              <ShareMenu title={item.title} url={shareUrl} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
