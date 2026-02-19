import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { NewsItem } from "./use-news";

export function useCryptoNews() {
  const [cryptoNews, setCryptoNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchCryptoNews = useCallback(async () => {
    const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from("news")
      .select("*")
      .eq("is_crypto", true)
      .eq("is_digest", false)
      .gte("published_at", since)
      .order("published_at", { ascending: false })
      .limit(200);

    if (error) {
      console.error("Error fetching crypto news:", error);
      return;
    }
    setCryptoNews(data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchCryptoNews();

    // Realtime subscription — tanpa notifikasi toast
    const channel = supabase
      .channel("crypto-news-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "news", filter: "is_crypto=eq.true" },
        (payload) => {
          const newItem = payload.new as NewsItem;
          // Jangan tampilkan digest kripto di tab Kripto
          if (!newItem.is_digest) {
            setCryptoNews((prev) => [newItem, ...prev]);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchCryptoNews]);

  return { cryptoNews, loading, refetch: fetchCryptoNews };
}
