import { RefreshCw, Loader2, TrendingUp } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useLang } from "@/contexts/LangContext";

interface HeaderProps {
  newsCount: number;
  onRefresh: () => void;
  isFetching?: boolean;
}

export function Header({ newsCount, onRefresh, isFetching: externalFetching }: HeaderProps) {
  const [internalFetching, setInternalFetching] = useState(false);
  const isFetching = externalFetching ?? internalFetching;
  const { toast } = useToast();
  const { t } = useLang();

  const triggerFetch = async () => {
    // If fetching is controlled externally, just call onRefresh
    if (externalFetching !== undefined) {
      onRefresh();
      return;
    }
    setInternalFetching(true);
    try {
      const { error } = await supabase.functions.invoke("fetch-news");
      if (error) throw error;
      onRefresh();
      toast({ title: t.feedUpdated, description: t.feedUpdatedDesc });
    } catch (e) {
      toast({
        title: t.feedError,
        description: t.feedErrorDesc,
        variant: "destructive",
      });
    } finally {
      setInternalFetching(false);
    }
  };

  const now = new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  return (
    <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-20">
      <div className="max-w-2xl mx-auto px-4 py-3">
        <div className="flex items-center justify-between gap-3">

          {/* LEFT: Logo + Title */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="p-1.5 rounded-md bg-primary/10 border border-primary/20">
              <TrendingUp size={16} className="text-primary" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold text-foreground tracking-tight whitespace-nowrap">
                {t.siteTitle}
              </div>
              <div className="text-[10px] text-muted-foreground font-mono whitespace-nowrap">
                INDONESIA · REAL-TIME
              </div>
            </div>
          </div>

          {/* MIDDLE: Article count + time — hidden on very small screens */}
          <div className="hidden sm:flex items-center gap-3 flex-1 justify-center">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary/5 border border-primary/10 whitespace-nowrap">
              <span className="live-pulse inline-block h-1.5 w-1.5 rounded-full bg-primary shrink-0"></span>
              <span className="font-mono text-xs text-primary font-semibold">
                {newsCount} {t.articles}
              </span>
            </div>
            <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
              {now} WIB
            </span>
          </div>

          {/* RIGHT: Refresh */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={triggerFetch}
              disabled={isFetching}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-secondary border border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all disabled:opacity-50 whitespace-nowrap"
            >
              {isFetching ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <RefreshCw size={12} />
              )}
              <span className="hidden sm:inline">{t.updateFeed}</span>
            </button>
          </div>

        </div>
      </div>
    </header>
  );
}
