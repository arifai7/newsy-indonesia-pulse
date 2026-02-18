import { BookOpen, Layers } from "lucide-react";

type FeedTab = "digest" | "all";

interface NewsFeedTabsProps {
  active: FeedTab;
  onChange: (tab: FeedTab) => void;
}

export function NewsFeedTabs({ active, onChange }: NewsFeedTabsProps) {
  return (
    <div className="flex items-center gap-2 p-1 rounded-lg bg-secondary border border-border w-fit">
      <button
        onClick={() => onChange("digest")}
        className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-semibold transition-all duration-200 ${
          active === "digest"
            ? "bg-card border border-border text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <BookOpen size={13} />
        <span>Rangkuman</span>
      </button>
      <button
        onClick={() => onChange("all")}
        className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-semibold transition-all duration-200 ${
          active === "all"
            ? "bg-card border border-border text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <Layers size={13} />
        <span>Seluruh Berita</span>
      </button>
    </div>
  );
}
