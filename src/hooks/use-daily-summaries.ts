import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface DailySummary {
  id: string;
  summary_date: string;
  title: string;
  summary: string;
  article_count: number;
  digest_count: number;
  top_categories: string[];
  type: string; // "economy" | "crypto"
  created_at: string;
}

export function useDailySummaries() {
  const [summaries, setSummaries] = useState<DailySummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      const { data, error } = await supabase
        .from("daily_summaries")
        .select("*")
        .order("summary_date", { ascending: false })
        .order("type", { ascending: true }) // economy before crypto
        .limit(60);

      if (!error) setSummaries((data as DailySummary[]) || []);
      setLoading(false);
    };
    fetch();
  }, []);

  return { summaries, loading };
}
