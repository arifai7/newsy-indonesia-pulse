import { RefreshCw, Loader2, TrendingUp } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface HeaderProps {
  newsCount: number;
  onRefresh: () => void;
}

export function Header({ newsCount, onRefresh }: HeaderProps) {
  const [isFetching, setIsFetching] = useState(false);
  const { toast } = useToast();

  const triggerFetch = async () => {
    setIsFetching(true);
    try {
      const { error } = await supabase.functions.invoke("fetch-news");
      if (error) throw error;
      onRefresh();
      toast({ title: "✅ Feed diperbarui", description: "Berita terbaru berhasil dimuat." });
    } catch (e) {
      toast({
        title: "Gagal memuat berita",
        description: "Coba lagi beberapa saat.",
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
      <div className="max-w-2xl mx-auto px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-md bg-primary/10 border border-primary/20">
                <TrendingUp size={16} className="text-primary" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-foreground tracking-tight leading-none">
                  Berita Ekonomi
                </h1>
                <p className="text-[10px] text-muted-foreground font-mono mt-0.5">
                  INDONESIA · REAL-TIME
                </p>
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary/5 border border-primary/10">
              <span className="live-pulse inline-block h-1.5 w-1.5 rounded-full bg-primary"></span>
              <span className="font-mono text-[10px] text-primary font-semibold">{newsCount} artikel</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:block font-mono text-xs text-muted-foreground">
              {now} WIB
            </span>
            <button
              onClick={triggerFetch}
              disabled={isFetching}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-secondary border border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all disabled:opacity-50"
            >
              {isFetching ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <RefreshCw size={12} />
              )}
              <span className="hidden sm:inline">Perbarui Feed</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
