import { useMemo, useState } from "react";
import { useCryptoNews } from "@/hooks/use-crypto-news";
import { useGlobalNews } from "@/hooks/use-global-news";
import { NewsCard } from "@/components/NewsCard";
import { SearchBar } from "@/components/SearchBar";
import { Header } from "@/components/Header";
import { NewsFeedTabs, FeedTab } from "@/components/NewsFeedTabs";
import { Loader2, Bitcoin, Globe } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const Index = () => {
  const { cryptoNews, loading: cryptoLoading, refetch: refetchCrypto } = useCryptoNews();
  const { globalNews, loading: globalLoading, refetch: refetchGlobal } = useGlobalNews();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<FeedTab>("crypto");
  const [isFetchingCrypto, setIsFetchingCrypto] = useState(false);
  const [isFetchingGlobal, setIsFetchingGlobal] = useState(false);

  const handleTabChange = (tab: FeedTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const filteredCrypto = useMemo(() => {
    return cryptoNews.filter((item) =>
      !search ||
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      (item.summary || "").toLowerCase().includes(search.toLowerCase()) ||
      item.source.toLowerCase().includes(search.toLowerCase())
    );
  }, [cryptoNews, search]);

  const filteredGlobal = useMemo(() => {
    return globalNews.filter((item) =>
      !search ||
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      (item.summary || "").toLowerCase().includes(search.toLowerCase()) ||
      item.source.toLowerCase().includes(search.toLowerCase())
    );
  }, [globalNews, search]);

  const handleRefetchCrypto = async () => {
    setIsFetchingCrypto(true);
    try {
      const { error } = await supabase.functions.invoke("fetch-crypto-news");
      if (error) throw error;
      await refetchCrypto();
    } catch { /* silent */ }
    finally { setIsFetchingCrypto(false); }
  };

  const handleRefetchGlobal = async () => {
    setIsFetchingGlobal(true);
    try {
      const { error } = await supabase.functions.invoke("fetch-global-news");
      if (error) throw error;
      await refetchGlobal();
    } catch { /* silent */ }
    finally { setIsFetchingGlobal(false); }
  };

  const currentCount = activeTab === "crypto" ? filteredCrypto.length : filteredGlobal.length;
  const onRefresh = activeTab === "crypto" ? handleRefetchCrypto : handleRefetchGlobal;
  const isFetching = activeTab === "crypto" ? isFetchingCrypto : isFetchingGlobal;

  return (
    <div className="min-h-screen bg-background">
      <Header newsCount={currentCount} onRefresh={onRefresh} isFetching={isFetching} />

      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm border-b border-border/40 pb-2 pt-2 px-3 sm:px-4">
        <div className="max-w-2xl mx-auto space-y-2 sm:space-y-3">
          <NewsFeedTabs active={activeTab} onChange={handleTabChange} />
          <SearchBar value={search} onChange={setSearch} />
        </div>
      </div>

      <main className="max-w-2xl mx-auto px-3 sm:px-4 py-4 sm:py-6">

        {/* CRYPTO TAB */}
        {activeTab === "crypto" && (
          <>
            {cryptoLoading && (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <Loader2 size={24} className="animate-spin text-primary" />
                <p className="text-sm text-muted-foreground font-mono">Memuat berita kripto...</p>
              </div>
            )}
            {!cryptoLoading && filteredCrypto.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <div className="p-4 rounded-full bg-muted border border-border">
                  <Bitcoin size={24} className="text-muted-foreground" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-foreground">Belum ada berita kripto</p>
                  <p className="text-xs text-muted-foreground mt-1">Klik tombol perbarui untuk memuat berita kripto terbaru.</p>
                </div>
              </div>
            )}
            {!cryptoLoading && filteredCrypto.length > 0 && (
              <div className="space-y-0">
                {filteredCrypto.map((item, index) => (
                  <NewsCard key={item.id} item={item} isNew={index === 0} />
                ))}
              </div>
            )}
            {!cryptoLoading && filteredCrypto.length > 0 && (
              <div className="mt-8 pt-6 border-t border-border text-center">
                <p className="text-xs text-muted-foreground font-mono">
                  Menampilkan {filteredCrypto.length} berita kripto · Diterjemahkan ke Bahasa Indonesia
                </p>
              </div>
            )}
          </>
        )}

        {/* GLOBAL TAB */}
        {activeTab === "global" && (
          <>
            {globalLoading && (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <Loader2 size={24} className="animate-spin text-primary" />
                <p className="text-sm text-muted-foreground font-mono">Memuat berita global...</p>
              </div>
            )}
            {!globalLoading && filteredGlobal.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <div className="p-4 rounded-full bg-muted border border-border">
                  <Globe size={24} className="text-muted-foreground" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-foreground">Belum ada berita global</p>
                  <p className="text-xs text-muted-foreground mt-1">Klik tombol perbarui untuk memuat berita dari Bloomberg, Reuters, FT, dan lainnya.</p>
                </div>
              </div>
            )}
            {!globalLoading && filteredGlobal.length > 0 && (
              <div className="space-y-0">
                {filteredGlobal.map((item, index) => (
                  <NewsCard key={item.id} item={item} isNew={index === 0} />
                ))}
              </div>
            )}
            {!globalLoading && filteredGlobal.length > 0 && (
              <div className="mt-8 pt-6 border-t border-border text-center">
                <p className="text-xs text-muted-foreground font-mono">
                  Menampilkan {filteredGlobal.length} berita global · Diterjemahkan ke Bahasa Indonesia
                </p>
              </div>
            )}
          </>
        )}

      </main>
    </div>
  );
};

export default Index;
