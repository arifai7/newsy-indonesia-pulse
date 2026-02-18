import { Flame } from "lucide-react";

interface TopPicksBarProps {
  active: boolean;
  onToggle: () => void;
  count: number;
}

export function TopPicksBar({ active, onToggle, count }: TopPicksBarProps) {
  return (
    <div className="flex items-center gap-3">
      <button
        onClick={onToggle}
        className={`flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-semibold transition-all duration-200 ${
          active
            ? "bg-orange-500/15 border-orange-500/50 text-orange-400 shadow-sm shadow-orange-500/10"
            : "bg-secondary border-border text-muted-foreground hover:border-orange-500/40 hover:text-orange-400/80"
        }`}
      >
        <Flame size={14} className={active ? "text-orange-400" : ""} />
        <span>Berita Penting</span>
        {count > 0 && (
          <span
            className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-mono font-bold ${
              active
                ? "bg-orange-400/20 text-orange-300"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {count}
          </span>
        )}
      </button>

      {active ? (
        <p className="text-xs text-muted-foreground font-mono">
          Skor AI ≥ 7/10 · 24 jam terakhir
        </p>
      ) : (
        <p className="text-xs text-muted-foreground font-mono hidden sm:block">
          Dinilai AI · skor urgensi
        </p>
      )}
    </div>
  );
}
