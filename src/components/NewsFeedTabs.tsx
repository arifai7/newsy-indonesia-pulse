import { BookOpen, Layers, Archive, Bitcoin, Info, Globe } from "lucide-react";

export type FeedTab = "digest" | "all" | "global" | "archive" | "crypto" | "info";

interface NewsFeedTabsProps {
  active: FeedTab;
  onChange: (tab: FeedTab) => void;
}

export function NewsFeedTabs({ active, onChange }: NewsFeedTabsProps) {
  // Desktop: Rangkuman, Kripto, Global, Domestik, Arsip, Info
  const desktopTabs: { id: FeedTab; label: string; icon: React.ReactNode }[] = [
    { id: "digest", label: "Rangkuman", icon: <BookOpen size={13} /> },
    { id: "crypto", label: "Kripto", icon: <Bitcoin size={13} /> },
    { id: "global", label: "Global", icon: <Globe size={13} /> },
    { id: "all", label: "Domestik", icon: <Layers size={13} /> },
    { id: "archive", label: "Arsip", icon: <Archive size={13} /> },
    { id: "info", label: "Info", icon: <Info size={13} /> },
  ];

  // Mobile top row: Kripto, Global, Domestik
  const mobileTopTabs: { id: FeedTab; label: string; icon: React.ReactNode }[] = [
    { id: "crypto", label: "Kripto", icon: <Bitcoin size={13} /> },
    { id: "global", label: "Global", icon: <Globe size={13} /> },
    { id: "all", label: "Domestik", icon: <Layers size={13} /> },
  ];

  // Mobile bottom row: Rangkuman, Arsip, Info
  const mobileBottomTabs: { id: FeedTab; label: string; icon: React.ReactNode }[] = [
    { id: "digest", label: "Rangkuman", icon: <BookOpen size={13} /> },
    { id: "archive", label: "Arsip", icon: <Archive size={13} /> },
    { id: "info", label: "Info", icon: <Info size={13} /> },
  ];

  const renderMobileButton = (tab: { id: FeedTab; label: string; icon: React.ReactNode }) => (
    <button
      key={tab.id}
      onClick={() => onChange(tab.id)}
      className={`flex items-center justify-center gap-1.5 flex-1 px-2 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 whitespace-nowrap ${
        active === tab.id
          ? "bg-card border border-border text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {tab.icon}
      <span>{tab.label}</span>
    </button>
  );

  return (
    <>
      {/* Mobile: 2 rows */}
      <div className="flex flex-col gap-1 sm:hidden p-1 rounded-lg bg-secondary border border-border w-full">
        <div className="flex gap-1">
          {mobileTopTabs.map(renderMobileButton)}
        </div>
        <div className="flex gap-1">
          {mobileBottomTabs.map(renderMobileButton)}
        </div>
      </div>

      {/* Desktop: 1 row, full width to match search bar */}
      <div className="hidden sm:flex items-center gap-1 p-1 rounded-lg bg-secondary border border-border w-full">
        {desktopTabs.map(tab => (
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
    </>
  );
}
