import { useMemo, useState } from "react";
import { useNews } from "@/hooks/use-news";
import { NewsCard } from "@/components/NewsCard";
import { SearchBar } from "@/components/SearchBar";
import { Header } from "@/components/Header";
import { NewsFeedTabs } from "@/components/NewsFeedTabs";
import { Loader2, Rss } from "lucide-react";
import { useLang } from "@/contexts/LangContext";

type FeedTab = "digest" | "all";

const Index = () => {
  const { news, loading, refetch } = useNews();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<FeedTab>("digest");
  const { t } = useLang();

  const filteredNews = useMemo(() => {
    const base = activeTab === "digest"
      ? news.filter((item) => item.is_digest)
      : news.filter((item) => !item.is_digest);
    return base.filter((item) => {
      return (
        !search ||
        item.title.toLowerCase().includes(search.toLowerCase()) ||
        (item.summary || "").toLowerCase().includes(search.toLowerCase()) ||
        item.source.toLowerCase().includes(search.toLowerCase())
      );
    });
  }, [news, activeTab, search]);

  return (
    <div className="min-h-screen bg-background">
      <Header newsCount={filteredNews.length} onRefresh={refetch} />

      <main className="max-w-2xl mx-auto px-4 py-6">
        {/* Tabs + Search */}
        <div className="mb-6 space-y-3">
          <NewsFeedTabs active={activeTab} onChange={setActiveTab} />
          <SearchBar value={search} onChange={setSearch} />
        </div>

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
