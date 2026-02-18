import { formatDistanceToNow, differenceInMinutes } from "date-fns";
import { id as localeId, enUS } from "date-fns/locale";
import { Bitcoin, Copy, Check, Layers, TrendingUp } from "lucide-react";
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

  const summaryLines = summary
    ? summary
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
    : [];

  const handleCopy = () => {
    const text = `${title}\n\n${summary}\n\nSumber: ${item.source}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isDigest = item.is_digest === true;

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
      <div className="flex-1 pb-7">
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
          {item.urgency_score != null && item.urgency_score >= 7 && (
            <span
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${
                item.urgency_score >= 9
                  ? "bg-red-500/10 text-red-400 border-red-500/20"
                  : "bg-orange-500/10 text-orange-400 border-orange-500/20"
              }`}
              title={`Skor urgensi AI: ${item.urgency_score}/10`}
            >
              🔥 {item.urgency_score}/10
            </span>
          )}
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

          {/* Summary bullets */}
          {summaryLines.length > 0 && (
            <div className="px-4 py-3 space-y-2">
              {summaryLines.map((line, i) => (
                <p key={i} className="text-sm text-muted-foreground leading-relaxed">
                  {line.startsWith("•") || line.startsWith("-") ? line : `• ${line}`}
                </p>
              ))}
            </div>
          )}

          {/* Footer */}
          <div className="px-4 pb-2 flex items-center justify-between">
            {isDigest ? (
              <span />
            ) : (
              <SourceTag source={item.source} url={item.original_url} />
            )}
            <div className="flex items-center gap-1">
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded text-sm text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                title={t.copy}
              >
                {copied ? <Check size={13} className="text-primary" /> : <Copy size={13} />}
                {copied ? t.copied : t.copy}
              </button>
              <ShareMenu title={item.title} url={item.original_url} />
            </div>
          </div>

          {/* Digest caption — bottom */}
          {isDigest && (
            <div className="px-4 py-2 border-t border-primary/10 flex items-center gap-2">
              {item.is_crypto ? (
                <span className="flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  <Bitcoin size={9} /> Kripto
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-primary/8 text-primary/60 border border-primary/15">
                  <TrendingUp size={9} /> Ekonomi RI
                </span>
              )}
              <Layers size={11} className="text-primary/50 shrink-0" />
              <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-wider truncate">
                {t.autoSummary(item.source.replace(/^kilasan\s*(kripto\s*·\s*|·\s*)/i, ""))}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
