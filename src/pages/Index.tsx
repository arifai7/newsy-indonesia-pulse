import { useMemo, useState } from "react";
import { useNews } from "@/hooks/use-news";
import { useCryptoNews } from "@/hooks/use-crypto-news";
import { useGlobalNews } from "@/hooks/use-global-news";
import { NewsCard } from "@/components/NewsCard";
import { SearchBar } from "@/components/SearchBar";
import { Header } from "@/components/Header";
import { NewsFeedTabs, FeedTab } from "@/components/NewsFeedTabs";
import { DailySummaryCard } from "@/components/DailySummaryCard";
import { InfoTab } from "@/components/InfoTab";
import { useDailySummaries } from "@/hooks/use-daily-summaries";
import { Loader2, Rss, Bitcoin, Globe } from "lucide-react";
import { useLang } from "@/contexts/LangContext";
import { supabase } from "@/integrations/supabase/client";

const Index = () => {
  const { news, loading, refetch } = useNews();
  const { cryptoNews, loading: cryptoLoading, refetch: refetchCrypto } = useCryptoNews();
  const { globalNews, loading: globalLoading, refetch: refetchGlobal } = useGlobalNews();
  const { summaries, loading: archiveLoading } = useDailySummaries();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<FeedTab>("digest");

  const handleTabChange = (tab: FeedTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const [isFetchingCrypto, setIsFetchingCrypto] = useState(false);
  const [isFetchingGlobal, setIsFetchingGlobal] = useState(false);
  const { t } = useLang();

  const filteredNews = useMemo(() => {
    const base = activeTab === "digest"
      ? news.filter((item) => item.is_digest) // digest (domestik+global gabungan) & kripto
      : news.filter((item) => !item.is_digest && !item.is_crypto && !(item as unknown as Record<string, unknown>).is_global);
    return base.filter((item) => {
      return (
        !search ||
        item.title.toLowerCase().includes(search.toLowerCase()) ||
        (item.summary || "").toLowerCase().includes(search.toLowerCase()) ||
        item.source.toLowerCase().includes(search.toLowerCase())
      );
    });
  }, [news, activeTab, search]);

  const filteredCrypto = useMemo(() => {
    return cryptoNews.filter((item) => {
      return (
        !search ||
        item.title.toLowerCase().includes(search.toLowerCase()) ||
        (item.summary || "").toLowerCase().includes(search.toLowerCase()) ||
        item.source.toLowerCase().includes(search.toLowerCase())
      );
    });
  }, [cryptoNews, search]);

  const filteredGlobal = useMemo(() => {
    return globalNews.filter((item) => {
      return (
        !search ||
        item.title.toLowerCase().includes(search.toLowerCase()) ||
        (item.summary || "").toLowerCase().includes(search.toLowerCase()) ||
        item.source.toLowerCase().includes(search.toLowerCase())
      );
    });
  }, [globalNews, search]);

  const handleRefetchCrypto = async () => {
    setIsFetchingCrypto(true);
    try {
      const { error } = await supabase.functions.invoke("fetch-crypto-news");
      if (error) throw error;
      await refetchCrypto();
    } catch {
      // silent
    } finally {
      setIsFetchingCrypto(false);
    }
  };

  const handleRefetchGlobal = async () => {
    setIsFetchingGlobal(true);
    try {
      const { error } = await supabase.functions.invoke("fetch-global-news");
      if (error) throw error;
      await refetchGlobal();
    } catch {
      // silent
    } finally {
      setIsFetchingGlobal(false);
    }
  };

  const getOnRefresh = () => {
    if (activeTab === "crypto") return handleRefetchCrypto;
    if (activeTab === "global") return handleRefetchGlobal;
    return refetch;
  };

  const getIsFetching = () => {
    if (activeTab === "crypto") return isFetchingCrypto;
    if (activeTab === "global") return isFetchingGlobal;
    return false;
  };

  const currentCount = activeTab === "crypto"
    ? filteredCrypto.length
    : activeTab === "global"
    ? filteredGlobal.length
    : filteredNews.length;

  return (
    <div className="min-h-screen bg-background">
      <Header
        newsCount={currentCount}
        onRefresh={getOnRefresh()}
        isFetching={getIsFetching()}
      />

      {/* Sticky tabs + search bar */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm border-b border-border/40 pb-2 pt-2 px-3 sm:px-4">
        <div className="max-w-2xl mx-auto space-y-2 sm:space-y-3">
          <NewsFeedTabs active={activeTab} onChange={handleTabChange} />
          {activeTab !== "archive" && activeTab !== "info" && (
            <SearchBar value={search} onChange={setSearch} />
          )}
        </div>
      </div>

      <main className="max-w-2xl mx-auto px-3 sm:px-4 py-4 sm:py-6">

        {/* INFO TAB */}
        {activeTab === "info" && <InfoTab />}

        {/* ARCHIVE TAB */}
        {activeTab === "archive" && (
          <>
            {archiveLoading && (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <Loader2 size={24} className="animate-spin text-primary" />
                <p className="text-sm text-muted-foreground font-mono">{t.loading}</p>
              </div>
            )}
            {!archiveLoading && summaries.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <div className="p-4 rounded-full bg-muted border border-border">
                  <Rss size={24} className="text-muted-foreground" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-foreground">Belum ada arsip</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Arsip harian dibuat otomatis setiap hari setelah 2 hari berlalu.
                  </p>
                </div>
              </div>
            )}
            {!archiveLoading && summaries.length > 0 && (
              <div>
                {summaries.map(item => (
                  <DailySummaryCard key={item.id} item={item} />
                ))}
              </div>
            )}
          </>
        )}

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
                  <p className="text-xs text-muted-foreground mt-1">
                    Klik tombol perbarui untuk memuat berita kripto terbaru.
                  </p>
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
                  Menampilkan {filteredCrypto.length} dari {cryptoNews.length} berita kripto · Diterjemahkan ke Bahasa Indonesia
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
                  <p className="text-xs text-muted-foreground mt-1">
                    Klik tombol perbarui untuk memuat berita dari Bloomberg, Reuters, FT, dan lainnya.
                  </p>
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
                  Menampilkan {filteredGlobal.length} dari {globalNews.length} berita global · Diterjemahkan ke Bahasa Indonesia
                </p>
              </div>
            )}
          </>
        )}

        {/* DIGEST & DOMESTIK TABS */}
        {activeTab !== "archive" && activeTab !== "crypto" && activeTab !== "global" && activeTab !== "info" && (
          <>
            {loading && (
              <div className="flex flex-col items-center justify-center py-20 gap-4">
                <Loader2 size={24} className="animate-spin text-primary" />
                <p className="text-sm text-muted-foreground font-mono">{t.loading}</p>
              </div>
            )}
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
            {!loading && filteredNews.length > 0 && (
              <div className="space-y-0">
                {filteredNews.map((item, index) => (
                  <NewsCard key={item.id} item={item} isNew={index === 0} />
                ))}
              </div>
            )}
            {!loading && filteredNews.length > 0 && (
              <div className="mt-8 pt-6 border-t border-border text-center">
                <p className="text-xs text-muted-foreground font-mono">
                  {activeTab === "digest"
                    ? `Menampilkan ${filteredNews.length} dari ${news.filter(n => n.is_digest).length} rangkuman`
                    : `Menampilkan ${filteredNews.length} dari ${news.filter(n => !n.is_digest && !n.is_crypto && !(n as unknown as Record<string, unknown>).is_global).length} berita Domestik`}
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
