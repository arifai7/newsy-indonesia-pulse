import { BookOpen, Layers, Archive, Bitcoin, Info } from "lucide-react";

export type FeedTab = "digest" | "all" | "archive" | "crypto" | "info";

interface NewsFeedTabsProps {
  active: FeedTab;
  onChange: (tab: FeedTab) => void;
}

export function NewsFeedTabs({ active, onChange }: NewsFeedTabsProps) {
  const tabs: { id: FeedTab; label: string; icon: React.ReactNode }[] = [
    { id: "digest", label: "Rangkuman", icon: <BookOpen size={13} /> },
    { id: "all", label: "Ekonomi RI", icon: <Layers size={13} /> },
    { id: "crypto", label: "Kripto", icon: <Bitcoin size={13} /> },
    { id: "archive", label: "Arsip", icon: <Archive size={13} /> },
    { id: "info", label: "Info", icon: <Info size={13} /> },
  ];

  return (
    <div className="flex items-center gap-1 p-1 rounded-lg bg-secondary border border-border w-full sm:w-fit">
      {tabs.map(tab => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={`flex items-center justify-center gap-1.5 flex-1 sm:flex-none sm:px-4 px-2 py-1.5 rounded-md text-xs sm:text-sm font-semibold transition-all duration-200 whitespace-nowrap ${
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
