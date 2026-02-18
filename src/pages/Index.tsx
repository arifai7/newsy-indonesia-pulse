import { useMemo, useState } from "react";
import { useNews } from "@/hooks/use-news";
import { NewsCard } from "@/components/NewsCard";
import { SearchBar } from "@/components/SearchBar";
import { Header } from "@/components/Header";
import { TopPicksBar } from "@/components/TopPicksBar";
import { Loader2, Rss } from "lucide-react";
import { useLang } from "@/contexts/LangContext";

// Important categories for "Berita Penting" filter
const TOP_CATEGORIES = ["IHSG", "Rupiah", "Regulasi", "Makro", "Global", "Komoditas"];

const Index = () => {
  const { news, loading, refetch } = useNews();
  const [search, setSearch] = useState("");
  const [topPicksActive, setTopPicksActive] = useState(false);
  const { t } = useLang();

  const topPicksNews = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    return news.filter((item) => {
      const isRecent = new Date(item.published_at).getTime() >= cutoff;
      const isImportant = TOP_CATEGORIES.includes(item.category) || item.is_digest;
      return isRecent && isImportant;
    });
  }, [news]);

  const filteredNews = useMemo(() => {
    const base = topPicksActive ? topPicksNews : news;
    return base.filter((item) => {
      return (
        !search ||
        item.title.toLowerCase().includes(search.toLowerCase()) ||
        (item.summary || "").toLowerCase().includes(search.toLowerCase()) ||
        item.source.toLowerCase().includes(search.toLowerCase())
      );
    });
  }, [news, topPicksNews, topPicksActive, search]);

  return (
    <div className="min-h-screen bg-background">
      <Header newsCount={filteredNews.length} onRefresh={refetch} />

      <main className="max-w-2xl mx-auto px-4 py-6">
        {/* Top Picks + Search */}
        <div className="mb-6 space-y-3">
          <TopPicksBar
            active={topPicksActive}
            onToggle={() => setTopPicksActive((v) => !v)}
            count={topPicksNews.length}
          />
          <SearchBar value={search} onChange={setSearch} />
        </div>

        {/* Top Picks active banner */}
        {topPicksActive && !loading && (
          <div className="mb-4 px-3 py-2 rounded-lg border border-orange-500/20 bg-orange-500/5 flex items-center gap-2">
            <span className="text-orange-400 text-xs font-mono font-semibold uppercase tracking-wider">
              🔥 Menampilkan {filteredNews.length} berita penting 24 jam terakhir
            </span>
            <button
              onClick={() => setTopPicksActive(false)}
              className="ml-auto text-[10px] text-muted-foreground hover:text-foreground underline"
            >
              Lihat semua
            </button>
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <Loader2 size={24} className="animate-spin text-primary" />
            <p className="text-sm text-muted-foreground font-mono">{t.loading}</p>
          </div>
        )}

        {/* Empty state */}
        {!loading && filteredNews.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="p-4 rounded-full bg-muted border border-border">
              <Rss size={24} className="text-muted-foreground" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-foreground">{t.noNews}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {search ? t.noNewsSearch(search) : t.noNewsTip}
              </p>
            </div>
          </div>
        )}

        {/* Timeline */}
        {!loading && filteredNews.length > 0 && (
          <div className="space-y-0">
            {filteredNews.map((item, index) => (
              <NewsCard
                key={item.id}
                item={item}
                isNew={index === 0}
              />
            ))}
          </div>
        )}

        {/* Footer */}
        {!loading && filteredNews.length > 0 && (
          <div className="mt-8 pt-6 border-t border-border text-center">
            <p className="text-xs text-muted-foreground font-mono">
              {t.showing(filteredNews.length, news.length)}
            </p>
          </div>
        )}
      </main>
    </div>
  );
};

export default Index;
