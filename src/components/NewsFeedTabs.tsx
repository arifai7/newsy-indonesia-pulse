import { BookOpen, Layers, Archive, Bitcoin } from "lucide-react";

export type FeedTab = "digest" | "all" | "archive" | "crypto";

interface NewsFeedTabsProps {
  active: FeedTab;
  onChange: (tab: FeedTab) => void;
}

export function NewsFeedTabs({ active, onChange }: NewsFeedTabsProps) {
  const tabs: { id: FeedTab; label: string; icon: React.ReactNode }[] = [
    { id: "digest", label: "Rangkuman", icon: <BookOpen size={13} /> },
    { id: "all", label: "Seluruh Berita", icon: <Layers size={13} /> },
    { id: "crypto", label: "Kripto", icon: <Bitcoin size={13} /> },
    { id: "archive", label: "Arsip", icon: <Archive size={13} /> },
  ];

  return (
    <div className="flex items-center gap-1 p-1 rounded-lg bg-secondary border border-border w-fit">
      {tabs.map(tab => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-semibold transition-all duration-200 ${
            active === tab.id
              ? "bg-card border border-border text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {tab.icon}
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  );
}
