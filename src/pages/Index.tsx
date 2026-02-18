import { useMemo, useState } from "react";
import { useNews } from "@/hooks/use-news";
import { NewsCard } from "@/components/NewsCard";
import { SearchBar } from "@/components/SearchBar";
import { CategoryFilter } from "@/components/CategoryFilter";
import { Header } from "@/components/Header";
import { Loader2, Rss } from "lucide-react";
import { Toaster } from "@/components/ui/toaster";

const Index = () => {
  const { news, loading, refetch } = useNews();
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const filteredNews = useMemo(() => {
    return news.filter((item) => {
      const matchesSearch =
        !search ||
        item.title.toLowerCase().includes(search.toLowerCase()) ||
        (item.summary || "").toLowerCase().includes(search.toLowerCase()) ||
        item.source.toLowerCase().includes(search.toLowerCase());
      const matchesCategory = !activeCategory || item.category === activeCategory;
      return matchesSearch && matchesCategory;
    });
  }, [news, search, activeCategory]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: news.length };
    news.forEach((item) => {
      counts[item.category] = (counts[item.category] || 0) + 1;
    });
    return counts;
  }, [news]);

  return (
    <div className="min-h-screen bg-background">
      <Header newsCount={filteredNews.length} onRefresh={refetch} />

      <main className="max-w-2xl mx-auto px-4 py-6">
        {/* Controls */}
        <div className="space-y-3 mb-8">
          <SearchBar value={search} onChange={setSearch} />
          <CategoryFilter
            active={activeCategory}
            onChange={setActiveCategory}
            counts={categoryCounts}
          />
        </div>

        {/* Loading state */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <Loader2 size={24} className="animate-spin text-primary" />
            <p className="text-sm text-muted-foreground font-mono">Memuat berita...</p>
          </div>
        )}

        {/* Empty state */}
        {!loading && filteredNews.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="p-4 rounded-full bg-muted border border-border">
              <Rss size={24} className="text-muted-foreground" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-foreground">Tidak ada berita ditemukan</p>
              <p className="text-xs text-muted-foreground mt-1">
                {search ? `Tidak ada hasil untuk "${search}"` : "Coba perbarui feed"}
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
              Menampilkan {filteredNews.length} dari {news.length} artikel · Diperbarui real-time
            </p>
          </div>
        )}
      </main>

      <Toaster />
    </div>
  );
};

export default Index;
