const CATEGORY_CONFIG: Record<string, { label: string; color: string }> = {
  // Kategori Ekonomi Domestik
  "IHSG": { label: "IHSG", color: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  "Rupiah": { label: "Rupiah", color: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  "Komoditas": { label: "Komoditas", color: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20" },
  "Saham": { label: "Saham", color: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20" },
  "Global": { label: "Global", color: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20" },
  "Makro": { label: "Makro", color: "bg-primary/10 text-primary border-primary/20" },
  "Regulasi": { label: "Regulasi", color: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  // Kategori Global
  "Pasar Global": { label: "Pasar Global", color: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20" },
  "Ekonomi AS": { label: "Ekonomi AS", color: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  "Ekonomi Global": { label: "Ekonomi Global", color: "bg-violet-500/10 text-violet-400 border-violet-500/20" },
  "Energi": { label: "Energi", color: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  "Teknologi": { label: "Teknologi", color: "bg-sky-500/10 text-sky-400 border-sky-500/20" },
  "Cina": { label: "Cina", color: "bg-red-500/10 text-red-400 border-red-500/20" },
  "Eropa": { label: "Eropa", color: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  // Kategori Kripto
  "Bitcoin": { label: "Bitcoin", color: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  "Ethereum": { label: "Ethereum", color: "bg-violet-500/10 text-violet-400 border-violet-500/20" },
  "Altcoin": { label: "Altcoin", color: "bg-sky-500/10 text-sky-400 border-sky-500/20" },
  "DeFi": { label: "DeFi", color: "bg-teal-500/10 text-teal-400 border-teal-500/20" },
  "NFT": { label: "NFT", color: "bg-pink-500/10 text-pink-400 border-pink-500/20" },
  "Regulasi Kripto": { label: "Regulasi", color: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  "Pasar": { label: "Pasar", color: "bg-lime-500/10 text-lime-400 border-lime-500/20" },
  "Mining": { label: "Mining", color: "bg-stone-500/10 text-stone-400 border-stone-500/20" },
  "Kripto": { label: "Kripto", color: "bg-purple-500/10 text-purple-400 border-purple-500/20" },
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
