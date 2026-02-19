import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { NewsItem } from "./use-news";

export function useGlobalNews() {
  const [globalNews, setGlobalNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchGlobalNews = useCallback(async () => {
    const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from("news")
      .select("*")
      .eq("is_global" as never, true)
      .eq("is_digest", false)
      .gte("published_at", since)
      .order("published_at", { ascending: false })
      .limit(200);

    if (error) {
      console.error("Error fetching global news:", error);
      return;
    }
    setGlobalNews((data || []) as unknown as NewsItem[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchGlobalNews();

    const channel = supabase
      .channel("global-news-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "news" },
        (payload) => {
          const newItem = payload.new as Record<string, unknown>;
          if (newItem.is_global && !newItem.is_digest) {
            setGlobalNews((prev) => [newItem as unknown as NewsItem, ...prev]);
            toast({
              title: "🌐 Berita Global Baru",
              description: (newItem.title as string).slice(0, 60) + "...",
              duration: 4000,
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchGlobalNews, toast]);

  return { globalNews, loading, refetch: fetchGlobalNews };
}
