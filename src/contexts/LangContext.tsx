import { createContext, useContext, useState, ReactNode } from "react";

type Lang = "id" | "en";

export interface Translations {
  siteTitle: string;
  siteSubtitle: string;
  articles: string;
  updateFeed: string;
  feedUpdated: string;
  feedUpdatedDesc: string;
  feedError: string;
  feedErrorDesc: string;
  searchPlaceholder: string;
  loading: string;
  noNews: string;
  noNewsSearch: (q: string) => string;
  noNewsTip: string;
  showing: (n: number, total: number) => string;
  live: string;
  digest: (n: number | null) => string;
  autoSummary: (src: string) => string;
  merged: (n: number | null) => string;
  copy: string;
  copied: string;
  article: string;
  share: string;
  shareX: string;
  shareLinkedIn: string;
  shareWA: string;
  shareTelegram: string;
  shareCopyLink: string;
  linkCopied: string;
  dateLocale: string;
}

const id: Translations = {
  siteTitle: "Berita Ekonomi",
  siteSubtitle: "INDONESIA · REAL-TIME",
  articles: "artikel",
  updateFeed: "Perbarui Feed",
  feedUpdated: "✅ Feed diperbarui",
  feedUpdatedDesc: "Berita terbaru berhasil dimuat.",
  feedError: "Gagal memuat berita",
  feedErrorDesc: "Coba lagi beberapa saat.",
  searchPlaceholder: "Cari berita ekonomi...",
  loading: "Memuat berita...",
  noNews: "Tidak ada berita ditemukan",
  noNewsSearch: (q) => `Tidak ada hasil untuk "${q}"`,
  noNewsTip: "Coba perbarui feed",
  showing: (n, total) => `Menampilkan ${n} dari ${total} artikel · Diperbarui real-time`,
  live: "Live",
  digest: (n) => `Kilasan ${n || ""} Berita`,
  autoSummary: (src) => `Ringkasan otomatis · ${src}`,
  merged: (n) => `${n} artikel digabungkan`,
  copy: "Salin",
  copied: "Disalin!",
  article: "Artikel",
  share: "Bagikan",
  shareX: "X / Twitter",
  shareLinkedIn: "LinkedIn",
  shareWA: "WhatsApp",
  shareTelegram: "Telegram",
  shareCopyLink: "Salin Link",
  linkCopied: "Link disalin!",
  dateLocale: "id",
};

const en: Translations = {
  siteTitle: "Economy News",
  siteSubtitle: "INDONESIA · REAL-TIME",
  articles: "articles",
  updateFeed: "Refresh Feed",
  feedUpdated: "✅ Feed refreshed",
  feedUpdatedDesc: "Latest news loaded successfully.",
  feedError: "Failed to load news",
  feedErrorDesc: "Please try again in a moment.",
  searchPlaceholder: "Search economic news...",
  loading: "Loading news...",
  noNews: "No news found",
  noNewsSearch: (q) => `No results for "${q}"`,
  noNewsTip: "Try refreshing the feed",
  showing: (n, total) => `Showing ${n} of ${total} articles · Updated in real-time`,
  live: "Live",
  digest: (n) => `${n || ""} News Digest`,
  autoSummary: (src) => `Auto summary · ${src}`,
  merged: (n) => `${n} articles merged`,
  copy: "Copy",
  copied: "Copied!",
  article: "Article",
  share: "Share",
  shareX: "X / Twitter",
  shareLinkedIn: "LinkedIn",
  shareWA: "WhatsApp",
  shareTelegram: "Telegram",
  shareCopyLink: "Copy Link",
  linkCopied: "Link copied!",
  dateLocale: "en",
};

const translations: Record<Lang, Translations> = { id, en };

interface LangContextType {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Translations;
}

const LangContext = createContext<LangContextType | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>("id");
  return (
    <LangContext.Provider value={{ lang, setLang, t: translations[lang] }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang must be used within LangProvider");
  return ctx;
}
