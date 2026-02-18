const CATEGORY_CONFIG: Record<string, { label: string; color: string }> = {
  "IHSG": { label: "IHSG", color: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  "Rupiah": { label: "Rupiah", color: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  "Crypto": { label: "Crypto", color: "bg-purple-500/10 text-purple-400 border-purple-500/20" },
  "Komoditas": { label: "Komoditas", color: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20" },
  "Regulasi": { label: "Regulasi", color: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  "Saham": { label: "Saham", color: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20" },
  "Global": { label: "Global", color: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20" },
  "Makro": { label: "Makro", color: "bg-primary/10 text-primary border-primary/20" },
};

interface CategoryBadgeProps {
  category: string;
}

export function CategoryBadge({ category }: CategoryBadgeProps) {
  const config = CATEGORY_CONFIG[category] || CATEGORY_CONFIG["Makro"];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-mono font-semibold uppercase tracking-wider ${config.color}`}
    >
      {config.label}
    </span>
  );
}

export const ALL_CATEGORIES = Object.keys(CATEGORY_CONFIG);
export { CATEGORY_CONFIG };
