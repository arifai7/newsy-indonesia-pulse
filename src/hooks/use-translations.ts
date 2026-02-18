import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { NewsItem } from "./use-news";

export interface TranslatedItem {
  id: string;
  title: string;
  summary: string;
}

// In-memory cache keyed by article id
const cache = new Map<string, TranslatedItem>();

export function useTranslations(news: NewsItem[], lang: string) {
  const [translations, setTranslations] = useState<Map<string, TranslatedItem>>(new Map());
  const [translating, setTranslating] = useState(false);
  const lastLangRef = useRef<string>("id");
  const lastNewsIdsRef = useRef<string>("");

  useEffect(() => {
    if (lang !== "en") {
      setTranslations(new Map());
      lastLangRef.current = lang;
      return;
    }

    const currentIds = news.map(n => n.id).join(",");
    const alreadyDone =
      lastLangRef.current === "en" && lastNewsIdsRef.current === currentIds;

    if (alreadyDone) return;

    lastLangRef.current = lang;
    lastNewsIdsRef.current = currentIds;

    // Figure out which articles need translation (not in cache)
    const toTranslate = news.filter(n => !cache.has(n.id));

    // Seed translations with cached items first
    const initial = new Map<string, TranslatedItem>();
    news.forEach(n => {
      if (cache.has(n.id)) initial.set(n.id, cache.get(n.id)!);
    });
    setTranslations(new Map(initial));

    if (toTranslate.length === 0) return;

    setTranslating(true);

    // Translate in batches of 10 to avoid token limits
    const batchSize = 10;
    const batches: typeof toTranslate[] = [];
    for (let i = 0; i < toTranslate.length; i += batchSize) {
      batches.push(toTranslate.slice(i, i + batchSize));
    }

    const runBatches = async () => {
      for (const batch of batches) {
        try {
          const { data, error } = await supabase.functions.invoke("translate-news", {
            body: {
              articles: batch.map(a => ({
                id: a.id,
                title: a.title,
                summary: a.summary,
              })),
            },
          });

          if (!error && data?.translations) {
            const result: TranslatedItem[] = data.translations;
            result.forEach(t => cache.set(t.id, t));
            setTranslations(prev => {
              const next = new Map(prev);
              result.forEach(t => next.set(t.id, t));
              return next;
            });
          }
        } catch (e) {
          console.error("Translation batch failed:", e);
        }
      }
      setTranslating(false);
    };

    runBatches();
  }, [lang, news]);

  return { translations, translating };
}
