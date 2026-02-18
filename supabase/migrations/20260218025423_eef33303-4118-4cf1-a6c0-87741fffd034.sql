
-- Create news table
CREATE TABLE public.news (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT,
  original_url TEXT NOT NULL,
  source TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Makro',
  published_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  raw_content TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.news ENABLE ROW LEVEL SECURITY;

-- Allow public read access (this is a public news aggregator)
CREATE POLICY "News is publicly readable"
ON public.news
FOR SELECT
USING (true);

-- Enable realtime for news table
ALTER PUBLICATION supabase_realtime ADD TABLE public.news;

-- Insert some seed data for demonstration
INSERT INTO public.news (title, summary, original_url, source, category, published_at) VALUES
(
  'IHSG Dibuka Menguat 0.4% di Awal Perdagangan, Saham BBCA dan TLKM Memimpin Kenaikan',
  '• IHSG dibuka naik 28 poin (0,4%) ke level 7.042 pada sesi perdagangan pagi ini, didorong oleh aksi beli investor asing senilai Rp320 miliar.
• Saham BBCA naik 1,2% dan TLKM naik 0,8%, menjadi kontributor utama penguatan indeks di sektor perbankan dan telekomunikasi.
• Analis memperkirakan IHSG berpeluang menguji resistance 7.100 jika sentimen global tetap positif pasca data inflasi AS yang lebih rendah dari ekspektasi.',
  'https://www.cnbcindonesia.com/market/ihsg',
  'CNBC Indonesia',
  'IHSG',
  now() - INTERVAL '3 minutes'
),
(
  'Rupiah Menguat ke Rp15.420/USD, Ditopang Surplus Neraca Perdagangan yang Melampaui Ekspektasi',
  '• Rupiah menguat 0,3% ke level Rp15.420 per dolar AS, level terkuat dalam dua minggu terakhir, seiring surplus neraca perdagangan September mencapai USD3,8 miliar.
• Ekspor Indonesia naik 8,2% year-on-year, didorong oleh lonjakan harga batu bara dan kelapa sawit di pasar global.
• Bank Indonesia diperkirakan mempertahankan suku bunga acuan di 6,25% pada rapat November untuk menjaga stabilitas nilai tukar.',
  'https://www.kontan.co.id/rupiah',
  'Kontan',
  'Rupiah',
  now() - INTERVAL '8 minutes'
),
(
  'BI Rilis Regulasi Baru: Fintech Lending Wajib Modal Minimum Rp100 Miliar Mulai 2025',
  '• Bank Indonesia menetapkan kewajiban modal minimum baru bagi perusahaan fintech lending sebesar Rp100 miliar, naik dari sebelumnya Rp25 miliar, efektif Januari 2025.
• Kebijakan ini bertujuan memperkuat ketahanan industri pinjaman online dan melindungi nasabah dari risiko gagal bayar platform.
• Diperkirakan 40% dari 102 platform fintech lending aktif perlu melakukan restrukturisasi modal atau konsolidasi untuk memenuhi persyaratan baru.',
  'https://www.bisnis.com/fintech-bi',
  'Bisnis.com',
  'Regulasi',
  now() - INTERVAL '22 minutes'
),
(
  'Harga Emas Antam Naik Rp8.000 ke Rp1.148.000/Gram, Ikuti Tren Kenaikan Emas Global',
  '• Harga emas Antam naik Rp8.000 per gram menjadi Rp1.148.000 untuk ukuran 1 gram pada perdagangan Selasa pagi, menyentuh level tertinggi dalam sebulan.
• Kenaikan dipicu oleh melemahnya indeks dolar AS dan meningkatnya permintaan aset safe haven akibat ketidakpastian geopolitik di Timur Tengah.
• Harga emas global di pasar spot mencapai USD2.015 per troy ounce, mendekati resistance kuat di USD2.050.',
  'https://www.cnbcindonesia.com/emas',
  'CNBC Indonesia',
  'Komoditas',
  now() - INTERVAL '35 minutes'
),
(
  'Pemerintah Resmi Turunkan Harga Pertalite menjadi Rp9.000/Liter Mulai 1 Desember',
  '• Pemerintah mengumumkan penurunan harga BBM subsidi Pertalite dari Rp10.000 menjadi Rp9.000 per liter, efektif 1 Desember 2024, merespons penurunan harga minyak dunia.
• Langkah ini diperkirakan mengurangi beban subsidi APBN sebesar Rp8 triliun per kuartal sekaligus menekan laju inflasi komponen energi yang saat ini di angka 2,1%.
• Analis memproyeksikan dampak positif pada daya beli masyarakat dan penurunan biaya logistik sebesar 3-5% untuk sektor ritel dan manufaktur.',
  'https://www.kontan.co.id/bbm',
  'Kontan',
  'Makro',
  now() - INTERVAL '1 hour'
),
(
  'Saham GOTO Anjlok 4% Setelah Laporkan Kerugian Bersih Q3 Melampaui Estimasi Analis',
  '• Saham GoTo (GOTO) turun 4,2% ke Rp68 per saham setelah perusahaan melaporkan kerugian bersih Q3 sebesar Rp1,8 triliun, 23% lebih buruk dari estimasi konsensus.
• Pendapatan grup tumbuh 18% YoY namun margin operasional masih negatif di -12%, dengan divisi logistik menjadi segmen dengan kerugian terbesar.
• Manajemen berkomitmen mencapai EBITDA positif pada Q2 2025 melalui efisiensi biaya dan fokus pada segmen pengguna premium.',
  'https://www.bisnis.com/goto-saham',
  'Bisnis.com',
  'Saham',
  now() - INTERVAL '2 hours'
);
