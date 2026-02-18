import { ALL_CATEGORIES, CATEGORY_CONFIG } from "./CategoryBadge";

interface CategoryFilterProps {
  active: string | null;
  onChange: (cat: string | null) => void;
  counts: Record<string, number>;
}

export function CategoryFilter({ active, onChange, counts }: CategoryFilterProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        onClick={() => onChange(null)}
        className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${
          active === null
            ? "bg-primary text-primary-foreground border-primary"
            : "bg-secondary text-muted-foreground border-border hover:border-primary/40 hover:text-foreground"
        }`}
      >
        Semua {counts["all"] ? `(${counts["all"]})` : ""}
      </button>
      {ALL_CATEGORIES.map((cat) => {
        const config = CATEGORY_CONFIG[cat];
        const isActive = active === cat;
        return (
          <button
            key={cat}
            onClick={() => onChange(isActive ? null : cat)}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${
              isActive
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-secondary text-muted-foreground border-border hover:border-primary/40 hover:text-foreground"
            }`}
          >
            {config.label} {counts[cat] ? `(${counts[cat]})` : ""}
          </button>
        );
      })}
    </div>
  );
}
