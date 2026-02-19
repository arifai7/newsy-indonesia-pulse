import { Bitcoin, BookOpen, Archive, Zap, RefreshCw, TrendingUp, Globe, Layers } from "lucide-react";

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
          Platform agregasi berita ekonomi dan kripto berbahasa Indonesia secara real-time. Berita dikumpulkan otomatis dari sumber-sumber terpercaya — domestik, global, dan kripto — diringkas oleh AI, dan diperbarui setiap menit tanpa perlu refresh manual.
        </p>
      </div>

      {/* Tab Guide */}
      <div>
        <h2 className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 px-1">Panduan Tab</h2>
        <div className="space-y-2">
          {[
            {
              icon: <BookOpen size={14} className="text-primary" />,
              title: "Rangkuman",
              desc: "Kartu digest AI yang menggabungkan intisari Domestik & Global dalam satu kartu, plus kartu terpisah untuk Kripto. Diperbarui setiap 5 menit.",
            },
            {
              icon: <Bitcoin size={14} className="text-primary" />,
              title: "Kripto",
              desc: "Feed langsung berita kripto internasional (CoinDesk, CoinTelegraph, Decrypt, dll) yang sudah diterjemahkan ke Bahasa Indonesia. Update tiap 1 menit.",
            },
            {
              icon: <Globe size={14} className="text-primary/70" />,
              title: "Global",
              desc: "Berita ekonomi dari media internasional terkemuka (Bloomberg, WSJ, Financial Times, CNBC, Reuters) yang diterjemahkan ke Bahasa Indonesia. Update tiap 1 menit.",
            },
            {
              icon: <Layers size={14} className="text-primary" />,
              title: "Domestik",
              desc: "Berita ekonomi Indonesia dari CNBC Indonesia, Detik Finance, Katadata, Bloomberg Technoz, Bisnis.com, dan Kontan. Update tiap 1 menit.",
            },
            {
              icon: <Archive size={14} className="text-primary" />,
              title: "Arsip",
              desc: "Narasi ringkasan harian yang dibuat AI setiap tengah malam untuk tiga kategori: Domestik, Global, dan Kripto. Tersimpan permanen.",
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

      {/* Fitur Utama */}
      <div>
        <h2 className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 px-1">Fitur Utama</h2>
        <div className="space-y-2">
          {[
            {
              icon: <Zap size={14} className="text-primary" />,
              title: "Update Real-Time (1 Menit)",
              desc: "Semua feed (Domestik, Global, Kripto) diperbarui setiap 1 menit. Berita baru langsung muncul tanpa perlu refresh halaman.",
            },
            {
              icon: <TrendingUp size={14} className="text-primary" />,
              title: "Terjemahan AI Otomatis",
              desc: "Berita dari sumber global dan kripto berbahasa Inggris diterjemahkan secara otomatis ke Bahasa Indonesia oleh AI (Google Gemini).",
            },
            {
              icon: <RefreshCw size={14} className="text-primary" />,
              title: "Digest Gabungan (5 Menit)",
              desc: "Setiap 5 menit, AI merangkum berita Domestik & Global menjadi satu kartu dengan dua seksi: 🇮🇩 Intisari Domestik dan 🌐 Intisari Global.",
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
            <p className="text-xs font-mono text-primary/70 uppercase tracking-wider mb-2">Domestik</p>
            <div className="flex flex-wrap gap-2">
              {["CNBC Indonesia", "Detik Finance", "Katadata", "Bloomberg Technoz", "Bisnis.com", "Kontan"].map(s => (
                <span key={s} className="text-xs px-2 py-1 rounded bg-secondary border border-border text-muted-foreground font-mono">{s}</span>
              ))}
            </div>
          </div>
          <div className="border-t border-border pt-3">
            <p className="text-xs font-mono text-primary/70 uppercase tracking-wider mb-2">Global</p>
            <div className="flex flex-wrap gap-2">
              {["Bloomberg", "WSJ", "Financial Times", "CNBC", "Reuters"].map(s => (
                <span key={s} className="text-xs px-2 py-1 rounded bg-secondary border border-border text-muted-foreground font-mono">{s}</span>
              ))}
            </div>
          </div>
          <div className="border-t border-border pt-3">
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-2">Kripto</p>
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
              { label: "Arsip Harian", value: "3 kategori · Tiap hari" },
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
          Domestik · Global · Kripto · Real-Time Indonesia
        </p>
      </div>

    </div>
  );
}
