import { DailySummary } from "@/hooks/use-daily-summaries";
import { Bitcoin, CalendarDays, FileText, TrendingUp } from "lucide-react";
import { format } from "date-fns";
import { id } from "date-fns/locale";
import { useState } from "react";

interface DailySummaryCardProps {
  item: DailySummary;
}

export function DailySummaryCard({ item }: DailySummaryCardProps) {
  const [expanded, setExpanded] = useState(false);

  const dateLabel = format(new Date(item.summary_date), "EEEE, d MMMM yyyy", { locale: id });
  const isCrypto = item.type === "crypto";

  // Split paragraphs — treat double newline as paragraph break
  // Single newlines within a paragraph are preserved via whitespace-pre-line
  const paragraphs = item.summary.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const hasMore = paragraphs.length > 2;

  return (
    <article className="border-b border-border last:border-0 py-5">
      {/* Date + Type badge */}
      <div className="flex items-center gap-2 mb-3">
        <CalendarDays size={13} className="text-muted-foreground/50 shrink-0" />
        <span className="text-[11px] font-mono text-muted-foreground/60 uppercase tracking-wider">{dateLabel}</span>
        <span className={`ml-auto flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full border ${
          isCrypto
            ? "bg-amber-500/8 text-amber-600 border-amber-500/20 dark:text-amber-400 dark:bg-amber-500/10"
            : "bg-primary/8 text-primary/70 border-primary/15"
        }`}>
          {isCrypto
            ? <><Bitcoin size={9} /> Kripto</>
            : <><TrendingUp size={9} /> Ekonomi</>
          }
        </span>
      </div>

      {/* Title */}
      <h2 className="text-base font-bold text-foreground leading-snug mb-3">
        {item.title}
      </h2>

      {/* Summary paragraphs */}
      <div className="text-sm text-muted-foreground leading-relaxed space-y-3">
        {(expanded ? paragraphs : paragraphs.slice(0, 2)).map((para, i) => (
          <p key={i} className="whitespace-pre-line">{para}</p>
        ))}
      </div>

      {hasMore && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="mt-2 text-xs text-primary/70 hover:text-primary transition-colors font-mono"
        >
          {expanded ? "Tampilkan lebih sedikit ↑" : "Baca selengkapnya ↓"}
        </button>
      )}

      {/* Footer meta */}
      <div className="mt-4 flex items-center gap-2 flex-wrap">
        {item.top_categories.slice(0, 3).map(cat => (
          <span key={cat} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border">
            {cat}
          </span>
        ))}
        <span className="ml-auto flex items-center gap-1 text-[10px] text-muted-foreground/50 font-mono">
          <FileText size={9} />
          {item.article_count} berita{item.digest_count > 0 ? ` · ${item.digest_count} rangkuman` : ""}
        </span>
      </div>
    </article>
  );
}
