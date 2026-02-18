import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export interface NewsItem {
  id: string;
  title: string;
  summary: string | null;
  original_url: string;
  source: string;
  category: string;
  published_at: string;
  created_at: string;
  is_digest?: boolean;
  source_count?: number | null;
  digested_at?: string | null;
  urgency_score?: number | null;
}

export function useNews() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchNews = useCallback(async () => {
    const { data, error } = await supabase
      .from("news")
      .select("*")
      .order("published_at", { ascending: false })
      .limit(50);

    if (error) {
      console.error("Error fetching news:", error);
      return;
    }
    setNews(data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchNews();

    // Realtime subscription
    const channel = supabase
      .channel("news-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "news" },
        (payload) => {
          const newItem = payload.new as NewsItem;
          setNews((prev) => [newItem, ...prev]);
          toast({
            title: "🔴 Berita Baru Masuk",
            description: newItem.title.slice(0, 60) + "...",
            duration: 4000,
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchNews, toast]);

  return { news, loading, refetch: fetchNews };
}
