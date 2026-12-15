-- Seed 4 Artikel SEO Perdana PT. Duta Sarana Transportasi (Idempotent via ON CONFLICT)
-- Jalankan di Supabase Cloud (lokal/demo) atau VPS Supabase DB setelah migrasi 20261214_blog_seo_columns.sql

DO $$
DECLARE
  v_company_id uuid;
BEGIN
  SELECT id INTO v_company_id FROM public.companies WHERE slug = 'dst' LIMIT 1;
  IF v_company_id IS NULL THEN
    SELECT id INTO v_company_id FROM public.companies ORDER BY created_at ASC LIMIT 1;
  END IF;

  IF v_company_id IS NULL THEN
    RAISE NOTICE 'Tidak ada data companies, seed blog dilewati.';
    RETURN;
  END IF;

  INSERT INTO public.blog_posts (
    company_id, title, slug, category, focus_keyword,
    meta_title, meta_description, excerpt, content,
    cover_image_url, is_published, published_at
  ) VALUES
  (
    v_company_id,
    'Ekspedisi Cargo Laut Surabaya ke Makassar via Kapal Cepat Ro-Ro',
    'ekspedisi-cargo-laut-surabaya-ke-makassar-kapal-roro',
    'Info Rute & Tarif',
    'ekspedisi surabaya makassar',
    'Ekspedisi Surabaya ke Makassar via Kapal Cepat Ro-Ro — PT. DST',
    'Kirim barang cargo laut dari Surabaya ke Makassar estimasi 3-4 hari via Kapal Cepat Ro-Ro. Didukung kantor cabang resmi di Makassar dan tracking resi real-time.',
    'Layanan pengiriman cargo laut dari Surabaya menuju Makassar via Kapal Cepat Ro-Ro estimasi 3–4 hari dengan dukungan kantor cabang resmi PT. DST di Makassar.',
    '## Pengiriman Cargo Cepat Surabaya ke Makassar

Kebutuhan distribusi barang dari Surabaya menuju Makassar dan wilayah Sulawesi Selatan terus meningkat setiap tahunnya. **PT. Duta Sarana Transportasi (PT. DST)** menyediakan layanan ekspedisi laut terjadwal dari Pelabuhan Tanjung Perak menuju Pelabuhan Soekarno-Hatta Makassar menggunakan **Kapal Cepat Ro-Ro dan Kontainer**.

### Keunggulan Kirim Barang Lewat PT. DST
- **Estimasi Pelayaran Cepat (3–4 Hari):** Jadwal kapal rutin meminimalkan waktu tunggu di pelabuhan.
- **Kantor Cabang Resmi di Makassar:** Mempercepat proses bongkar muat serta pengantaran door to door ke alamat penerima.
- **Skema Tarif Fleksibel:** Tersedia hitungan per Kg (minimal 50 Kg), kubikasi (CBM), maupun borongan proyek.
- **Tracking Resi Online:** Pantau perjalanan muatan secara transparan kapan saja melalui nomor resi pengiriman.

> Butuh estimasi ongkir atau jadwal kapal terdekat ke Makassar? Hubungi langsung tim marketing kami via WhatsApp dengan menginfokan jenis barang serta perkiraan berat atau dimensinya.',
    '/images/compro/blog-makassar.jpg',
    true,
    now() - interval '3 days'
  ),
  (
    v_company_id,
    'Panduan Kirim Barang Surabaya ke Banjarmasin: Hitungan Kg vs Kubikasi (CBM)',
    'panduan-kirim-barang-surabaya-banjarmasin-kg-vs-kubikasi',
    'Panduan Pengiriman',
    'ekspedisi surabaya banjarmasin',
    'Panduan Kirim Cargo Surabaya Banjarmasin: Kg vs Kubikasi — PT. DST',
    'Pahami perbedaan perhitungan ongkir per Kg dan Kubikasi (CBM) untuk ekspedisi Surabaya ke Banjarmasin agar biaya kirim bisnis Anda lebih hemat.',
    'Bingung menentukan hitungan berat (Kg) atau kubikasi (CBM) saat mengirim barang ke Banjarmasin? Simak panduan praktis agar ongkos kirim usaha Anda lebih efisien.',
    '## Memahami Perhitungan Berat Aktual vs Kubikasi (CBM)

Saat mengirim kargo antar pulau dari Surabaya menuju Banjarmasin (Kalimantan Selatan), memilih skema perhitungan yang tepat membantu menghemat biaya distribusi perusahaan Anda secara signifikan.

### 1. Kapan Menggunakan Tarif Per Kg?
Cocok untuk barang padat dan berat seperti **sparepart mesin, bahan bangunan, keramik, besi, atau produk sembako** dengan minimal kirim mulai 50 Kg.

### 2. Kapan Menggunakan Tarif Kubikasi (CBM)?
Cocok untuk barang berukuran besar namun bobotnya ringan seperti **furniture, kasur, produk plastik, dan dus kemasan**. Rumus kubikasi standar adalah `(Panjang × Lebar × Tinggi dalam cm) / 1.000.000`.

### 3. Didukung Cabang Resmi PT. DST Banjarmasin
Dengan adanya kantor cabang resmi kami di Banjarmasin, pengiriman Anda via Kapal Cepat Ro-Ro (estimasi 2–3 hari pelayaran) ditangani langsung oleh tim operasional kami hingga serah terima dokumen bukti terima (POD).',
    '/images/compro/blog-banjarmasin.jpg',
    true,
    now() - interval '2 days'
  ),
  (
    v_company_id,
    'Jasa Pengiriman Cargo Surabaya ke Balikpapan & Samarinda untuk Bisnis Proyek',
    'jasa-pengiriman-cargo-surabaya-balikpapan-samarinda-proyek',
    'Berita Logistik',
    'cargo surabaya balikpapan samarinda',
    'Cargo Surabaya ke Balikpapan & Samarinda untuk Proyek — PT. DST',
    'Solusi pengiriman material proyek, mesin industri, dan kontainer FCL/LCL dari Surabaya ke Balikpapan dan Samarinda dengan jadwal kapal rutin.',
    'Distribusi material konstruksi, mesin industri, dan kargo proyek dari Surabaya ke Balikpapan serta Samarinda dengan pilihan kontainer FCL/LCL dan truk borongan.',
    '## Solusi Logistik Proyek Kalimantan Timur

Pembangunan infrastruktur dan industri di Kalimantan Timur menuntut kepastian jadwal pengiriman dari pusat suplai di Jawa Timur. **PT. Duta Sarana Transportasi** hadir sebagai mitra logistik B2B terpercaya untuk rute **Surabaya – Balikpapan** dan **Surabaya – Samarinda**.

### Pilihan Moda Pengiriman Proyek
- **Kontainer FCL (20ft & 40ft):** Bersegel resmi dari gudang pengirim hingga lokasi tujuan, ideal untuk muatan proyek bernilai tinggi.
- **Kapal Cepat Ro-Ro & Trucking:** Cocok untuk pengiriman cepat alat kerja, genset, pipa, serta material proyek yang mengejar tenggat waktu.
- **Kerja Sama B2B & Termin Pembayaran:** Tersedia fasilitas kontrak rutin perusahaan lengkap dengan faktur/invoice resmi dan dokumentasi bukti terima (POD).',
    '/images/compro/blog-balikpapan.jpg',
    true,
    now() - interval '1 day'
  ),
  (
    v_company_id,
    'Tips Packing Aman Kirim Mobil, Motor & Barang Pindahan Antar Pulau',
    'tips-packing-aman-kirim-mobil-motor-pindahan-antar-pulau',
    'Tips Ekspedisi',
    'kirim mobil motor antar pulau',
    'Tips Packing Aman Kirim Mobil, Motor & Barang Pindahan — PT. DST',
    'Panduan persiapan dan standar packing aman sebelum mengirim mobil, sepeda motor, atau barang pindahan rumah antar pulau lewat kapal Ro-Ro.',
    'Persiapan penting sebelum mengirim kendaraan (mobil/motor) dan barang pindahan antar pulau lewat kapal Ro-Ro agar tiba mulus tanpa kendala.',
    '## Persiapan Penting Sebelum Pengiriman Antar Pulau

Pengiriman kendaraan dan barang pindahan melintasi laut membutuhkan penanganan khusus agar seluruh barang tiba dalam kondisi utuh dan mulus.

### Checklist Kirim Mobil & Sepeda Motor
- **Kosongkan barang berharga** di dalam kabin/bagasi kendaraan sebelum serah terima.
- **Sisakan bahan bakar secukupnya** (sekitar 1/4 tangki) untuk memudahkan proses bongkar muat naik-turun ramp kapal Ro-Ro.
- **Dokumentasi Kondisi Unit:** Tim operasional kami selalu melakukan pengecekan fisik kendaraan sebelum unit diberangkatkan.

### Standar Packing Barang Pindahan & Elektronik
- Gunakan **packing kayu** untuk barang pecah belah, kaca, atau mesin elektronik besar.
- Lapisi furniture dengan **bubble wrap dan stretch film** untuk melindungi dari goresan selama perjalanan.
- Manfaatkan **opsi asuransi pengiriman** untuk ketenangan ekstra pada barang bernilai tinggi.',
    '/images/compro/blog-packing.jpg',
    true,
    now()
  )
  ON CONFLICT (company_id, slug) DO NOTHING;
END $$;
