import { formatDistanceToNow, differenceInMinutes } from "date-fns";
import { id } from "date-fns/locale";
import { Copy, ExternalLink, Check } from "lucide-react";
import { useState } from "react";
import { NewsItem } from "@/hooks/use-news";
import { CategoryBadge } from "./CategoryBadge";
import { SourceTag } from "./SourceTag";

interface NewsCardProps {
  item: NewsItem;
  isNew?: boolean;
}

export function NewsCard({ item, isNew }: NewsCardProps) {
  const [copied, setCopied] = useState(false);

  const publishedAt = new Date(item.published_at);
  const minutesOld = differenceInMinutes(new Date(), publishedAt);
  const isLive = minutesOld < 5;

  const timeLabel = publishedAt.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }) + " WIB";

  const relativeTime = formatDistanceToNow(publishedAt, { addSuffix: true, locale: id });

  const summaryLines = item.summary
    ? item.summary
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.startsWith("•") || l.startsWith("-") || l.length > 0)
        .filter((l) => l.length > 0)
    : [];

  const handleCopy = () => {
    const text = `${item.title}\n\n${item.summary}\n\nSumber: ${item.source}\n${item.original_url}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className={`group relative flex gap-4 ${isNew ? "animate-slide-in-top" : "animate-fade-in"}`}
    >
      {/* Timeline dot and line */}
      <div className="flex flex-col items-center pt-1 shrink-0">
        <div className="relative">
          {isLive ? (
            <span className="flex h-3 w-3">
              <span className="animate-ticker-pulse absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
            </span>
          ) : (
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-border mt-0.5"></span>
          )}
        </div>
        <div className="w-px flex-1 mt-2 bg-gradient-to-b from-border/60 to-transparent min-h-8"></div>
      </div>

      {/* Card content */}
      <div className="flex-1 pb-6">
        {/* Header row */}
        <div className="flex items-center gap-2 mb-2 flex-wrap">
          {isLive && (
            <span className="flex items-center gap-1 text-primary font-mono text-xs font-semibold uppercase tracking-wider">
              <span className="live-pulse inline-block h-1.5 w-1.5 rounded-full bg-primary"></span>
              Live
            </span>
          )}
          <span className="font-mono text-xs text-muted-foreground">{timeLabel}</span>
          <span className="text-muted-foreground/40 text-xs">·</span>
          <span className="text-xs text-muted-foreground/60">{relativeTime}</span>
          <CategoryBadge category={item.category} />
        </div>

        {/* Card box */}
        <div className="rounded-lg border border-border bg-card hover:border-border/80 hover:bg-surface-elevated transition-all duration-200 overflow-hidden">
          {/* Title */}
          <div className="px-4 pt-4 pb-3">
            <h2 className="text-sm font-semibold leading-snug text-foreground group-hover:text-primary transition-colors">
              {item.title}
            </h2>
          </div>

          {/* Divider */}
          <div className="mx-4 border-t border-border/50"></div>

          {/* AI Summary */}
          {summaryLines.length > 0 && (
            <div className="px-4 py-3 space-y-1.5">
              {summaryLines.slice(0, 3).map((line, i) => (
                <p key={i} className="text-xs text-muted-foreground leading-relaxed">
                  {line.startsWith("•") || line.startsWith("-") ? line : `• ${line}`}
                </p>
              ))}
            </div>
          )}

          {/* Footer */}
          <div className="px-4 pb-3 flex items-center justify-between">
            <SourceTag source={item.source} url={item.original_url} />
            <div className="flex items-center gap-1">
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                title="Salin ringkasan"
              >
                {copied ? (
                  <Check size={11} className="text-primary" />
                ) : (
                  <Copy size={11} />
                )}
                {copied ? "Disalin!" : "Salin"}
              </button>
              <a
                href={item.original_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                title="Buka artikel asli"
              >
                <ExternalLink size={11} />
                Artikel
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
