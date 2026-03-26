import { Bitcoin, Globe } from "lucide-react";

export type FeedTab = "crypto" | "global";

interface NewsFeedTabsProps {
  active: FeedTab;
  onChange: (tab: FeedTab) => void;
}

export function NewsFeedTabs({ active, onChange }: NewsFeedTabsProps) {
  const tabs: { id: FeedTab; label: string; icon: React.ReactNode }[] = [
    { id: "crypto", label: "Kripto", icon: <Bitcoin size={13} /> },
    { id: "global", label: "Global", icon: <Globe size={13} /> },
  ];

  return (
    <div className="flex items-center gap-1 p-1 rounded-lg bg-secondary border border-border w-full">
      {tabs.map(tab => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={`flex items-center justify-center gap-1.5 flex-1 px-3 py-1.5 rounded-md text-sm font-semibold transition-all duration-200 whitespace-nowrap ${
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
