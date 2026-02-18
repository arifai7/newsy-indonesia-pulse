import { Bitcoin, BookOpen, Archive, Zap, RefreshCw, TrendingUp, Globe, Clock, Layers } from "lucide-react";

export function InfoTab() {
  return (
    <div className="space-y-6 pb-8">

      {/* Hero */}
      <div className="rounded-xl border border-border bg-card p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
            <TrendingUp size={20} className="text-primary" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-foreground">Berita Ekonomi & Kripto</h1>
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Real-Time · Indonesia</p>
          </div>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Platform agregasi berita ekonomi dan kripto Indonesia secara real-time. 
          Berita dikumpulkan otomatis dari sumber-sumber terpercaya, diringkas oleh AI, 
          dan diperbarui setiap menit — tanpa perlu refresh manual.
        </p>
      </div>

      {/* Fitur */}
      <div>
        <h2 className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 px-1">Fitur Utama</h2>
        <div className="space-y-2">
          {[
            {
              icon: <Zap size={14} className="text-primary" />,
              title: "Live Feed Ekonomi RI",
              desc: "Berita ekonomi dari CNBC Indonesia, Detik Finance, Katadata, Bloomberg Technoz diperbarui setiap menit.",
            },
            {
              icon: <Bitcoin size={14} className="text-amber-500" />,
              title: "Live Feed Kripto",
              desc: "Berita kripto internasional dari CoinDesk, CoinTelegraph, Decrypt, Bitcoin Magazine, dan The Block — diterjemahkan ke Bahasa Indonesia oleh AI.",
            },
            {
              icon: <Layers size={14} className="text-primary" />,
              title: "Rangkuman AI Otomatis",
              desc: "Setiap 5 menit, AI merangkum berita-berita terbaru menjadi satu kartu digest yang padat dan mudah dibaca. Tersedia untuk Ekonomi RI dan Kripto secara terpisah.",
            },
            {
              icon: <Archive size={14} className="text-primary" />,
              title: "Arsip Harian",
              desc: "Setiap tengah malam, AI membuat narasi ringkasan harian untuk berita Ekonomi RI dan Kripto. Arsip tersimpan permanen dan dapat diakses kapan saja.",
            },
            {
              icon: <RefreshCw size={14} className="text-primary" />,
              title: "Update Real-Time",
              desc: "Berita baru langsung muncul tanpa perlu refresh halaman, menggunakan teknologi websocket real-time.",
            },
          ].map((f, i) => (
            <div key={i} className="flex gap-3 p-4 rounded-lg border border-border bg-card hover:border-primary/20 transition-colors">
              <div className="mt-0.5 shrink-0">{f.icon}</div>
              <div>
                <p className="text-sm font-semibold text-foreground mb-0.5">{f.title}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Sumber Berita */}
      <div>
        <h2 className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 px-1">Sumber Berita</h2>
        <div className="rounded-lg border border-border bg-card p-4 space-y-3">
          <div>
            <p className="text-xs font-mono text-primary/70 uppercase tracking-wider mb-2">Ekonomi RI</p>
            <div className="flex flex-wrap gap-2">
              {["CNBC Indonesia", "Detik Finance", "Katadata", "Bloomberg Technoz"].map(s => (
                <span key={s} className="text-xs px-2 py-1 rounded bg-secondary border border-border text-muted-foreground font-mono">{s}</span>
              ))}
            </div>
          </div>
          <div className="border-t border-border pt-3">
            <p className="text-xs font-mono text-amber-600 dark:text-amber-400 uppercase tracking-wider mb-2">Kripto</p>
            <div className="flex flex-wrap gap-2">
              {["CoinDesk", "CoinTelegraph", "Decrypt", "Bitcoin Magazine", "The Block"].map(s => (
                <span key={s} className="text-xs px-2 py-1 rounded bg-secondary border border-border text-muted-foreground font-mono">{s}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Teknologi */}
      <div>
        <h2 className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 px-1">Teknologi</h2>
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "AI Model", value: "Google Gemini" },
              { label: "Update Feed", value: "Setiap 1 menit" },
              { label: "Digest AI", value: "Setiap 5 menit" },
              { label: "Arsip Harian", value: "Setiap tengah malam" },
            ].map((item, i) => (
              <div key={i}>
                <p className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-wider">{item.label}</p>
                <p className="text-xs font-semibold text-foreground mt-0.5">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center pt-2">
        <p className="text-[11px] font-mono text-muted-foreground/40 uppercase tracking-wider">
          Berita Ekonomi & Kripto · Real-Time Indonesia
        </p>
      </div>

    </div>
  );
}
