import { RefreshCw, Loader2, TrendingUp } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useLang } from "@/contexts/LangContext";

interface HeaderProps {
  newsCount: number;
  onRefresh: () => void;
}

export function Header({ newsCount, onRefresh }: HeaderProps) {
  const [isFetching, setIsFetching] = useState(false);
  const { toast } = useToast();
  const { lang, setLang, t } = useLang();

  const triggerFetch = async () => {
    setIsFetching(true);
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
      setIsFetching(false);
    }
  };

  const now = new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  return (
    <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-20">
      <div className="max-w-2xl mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-md bg-primary/10 border border-primary/20">
                <TrendingUp size={20} className="text-primary" />
              </div>
              <div>
                <h1 className="text-base font-bold text-foreground tracking-tight leading-none">
                  {t.siteTitle}
                </h1>
                <p className="text-xs text-muted-foreground font-mono mt-0.5">
                  {t.siteSubtitle}
                </p>
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-md bg-primary/5 border border-primary/10">
              <span className="live-pulse inline-block h-2 w-2 rounded-full bg-primary"></span>
              <span className="font-mono text-sm text-primary font-semibold">
                {newsCount} {t.articles}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:block font-mono text-sm text-muted-foreground">
              {now} WIB
            </span>

            {/* Language Toggle */}
            <div className="flex items-center rounded-md border border-border overflow-hidden">
              <button
                onClick={() => setLang("id")}
                className={`px-2.5 py-1.5 text-xs font-semibold font-mono transition-all ${
                  lang === "id"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                }`}
              >
                ID
              </button>
              <button
                onClick={() => setLang("en")}
                className={`px-2.5 py-1.5 text-xs font-semibold font-mono transition-all ${
                  lang === "en"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                }`}
              >
                EN
              </button>
            </div>

            <button
              onClick={triggerFetch}
              disabled={isFetching}
              className="flex items-center gap-2 px-4 py-2 rounded-md bg-secondary border border-border text-sm text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all disabled:opacity-50"
            >
              {isFetching ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <RefreshCw size={14} />
              )}
              <span className="hidden sm:inline">{t.updateFeed}</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
