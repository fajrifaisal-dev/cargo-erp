export interface ComproBranch {
  city: string;
  label: string;
  address: string;
  phone?: string;
  whatsapp: string;
  whatsappHref: string;
}

export interface ComproService {
  id: string;
  title: string;
  shortDesc: string;
  image: string;
  highlights: string[];
}

export interface ComproRoute {
  slug: string;
  origin: string;
  destination: string;
  island: 'Sulawesi' | 'Kalimantan';
  vesselType: string;
  estimatedDays: string;
  minWeight: string;
  startingRateLabel?: string | null; // Opsional; jika null tampil "Hubungi Marketing"
  summary: string;
  highlights: string[];
}

export interface ComproFaq {
  question: string;
  answer: string;
}

export const DST_SITE = {
  brandName: 'PT. Duta Sarana Transportasi',
  shortName: 'PT. DST',
  domain: 'https://dutasaranatransportasi.com',
  tagline: 'Ekspedisi Lintas Kalimantan & Sulawesi Via Kapal Ferry dan Kontainer',
  description:
    'PT. Duta Sarana Transportasi melayani jasa pengiriman cargo laut, kapal cepat Ro-Ro, kontainer FCL/LCL, kendaraan, dan borongan dari Surabaya ke Kalimantan dan Sulawesi.',
  logoFallback: '/images/compro/logo-dst.jpg',
  email: 'dst.sby@gmail.com',
  marketingWaDisplay: '0811-3232-444',
  marketingWaNumber: '628113232444',
  officePhone: '(031) 3503 741',
  operatingHours: 'Senin – Sabtu: 08.00 – 17.00 WIB',
} as const;

export function buildMarketingWaUrl(customText?: string): string {
  const defaultMsg =
    'Halo PT. Duta Sarana Transportasi, saya dapat info dari website dutasaranatransportasi.com, mau konsultasi tarif & jadwal pengiriman.';
  const text = encodeURIComponent(customText || defaultMsg);
  return `https://wa.me/${DST_SITE.marketingWaNumber}?text=${text}`;
}

export const DST_BRANCHES: ComproBranch[] = [
  {
    city: 'Surabaya',
    label: 'Kantor Pusat',
    address: 'Jl. Pesapen Kali No. 31, Krembangan Utara, Pabean Cantikan, Surabaya 60163',
    phone: '(031) 3503 741',
    whatsapp: '0811-3232-444',
    whatsappHref: 'https://wa.me/628113232444',
  },
  {
    city: 'Makassar',
    label: 'Cabang Sulawesi',
    address: 'Jl. Galangan Kapal Permandian II No. 5, Makassar, Sulawesi Selatan',
    whatsapp: '0811-3089-550',
    whatsappHref: 'https://wa.me/628113089550',
  },
  {
    city: 'Banjarmasin',
    label: 'Cabang Kalimantan',
    address: 'Jl. Yos Sudarso Komp. Airmantan No. 51, Banjarmasin, Kalimantan Selatan',
    whatsapp: '0811-3108-890',
    whatsappHref: 'https://wa.me/628113108890',
  },
];

export const DST_SERVICES: ComproService[] = [
  {
    id: 'roro',
    title: 'Pengiriman Kapal Ferry / Ro-Ro',
    shortDesc:
      'Pengiriman truk dan barang muatan besar langsung naik ke kapal cepat Ro-Ro dari Pelabuhan Tanjung Perak menuju Kalimantan dan Sulawesi.',
    image: '/images/compro/service-roro.jpg',
    highlights: ['Jadwal kapal rutin setiap minggu', 'Minim bongkar-muat ulang'],
  },
  {
    id: 'container',
    title: 'Kontainer FCL & LCL',
    shortDesc:
      'Solusi pengiriman peti kemas penuh (FCL 20ft/40ft) maupun konsolidasi (LCL) untuk distribusi partai besar dan kebutuhan proyek industri.',
    image: '/images/compro/service-container.jpg',
    highlights: ['Segel keamanan terjamin', 'Cocok untuk barang proyek & pabrik'],
  },
  {
    id: 'vehicle',
    title: 'Pengiriman Kendaraan & Alat Berat',
    shortDesc:
      'Pengiriman mobil, motor, armada operasional, hingga unit alat berat antar pulau dengan pengikatan standar keselamatan pelayaran.',
    image: '/images/compro/service-vehicle.jpg',
    highlights: ['Penanganan tim lapangan berpengalaman', 'Opsi asuransi perjalanan'],
  },
  {
    id: 'warehouse',
    title: 'Kargo Retail, Kubikasi & Borongan',
    shortDesc:
      'Layanan pengiriman kargo umum berdasarkan berat (Kg), kubikasi (CBM), maupun skema borongan antar pulau dengan sistem pelacakan resi real-time.',
    image: '/images/compro/service-warehouse.jpg',
    highlights: ['Fleksibel: Kg, Volume (CBM), atau Borongan', 'Bukti Terima (POD) terdokumentasi rapi'],
  },
];

export const DST_ROUTES: ComproRoute[] = [
  {
    slug: 'surabaya-makassar',
    origin: 'Surabaya',
    destination: 'Makassar',
    island: 'Sulawesi',
    vesselType: 'Kapal Cepat Ro-Ro & Kontainer',
    estimatedDays: '3 – 4 Hari',
    minWeight: 'Min. 50 Kg / Kubikasi / Borongan',
    startingRateLabel: null,
    summary:
      'Rute utama ekspedisi PT. Duta Sarana Transportasi dari Surabaya ke Makassar didukung kantor cabang resmi kami di Makassar untuk pengantaran cepat dan aman.',
    highlights: [
      'Keberangkatan kapal cepat rutin dari Tanjung Perak Surabaya',
      'Didukung kantor & tim operasional resmi di Makassar',
      'Melayani kargo retail, material proyek, kendaraan, dan kontainer',
    ],
  },
  {
    slug: 'surabaya-banjarmasin',
    origin: 'Surabaya',
    destination: 'Banjarmasin',
    island: 'Kalimantan',
    vesselType: 'Kapal Cepat Ro-Ro & Kontainer',
    estimatedDays: '2 – 3 Hari',
    minWeight: 'Min. 50 Kg / Kubikasi / Borongan',
    startingRateLabel: null,
    summary:
      'Layanan ekspedisi laut prioritas Surabaya menuju Banjarmasin dan seluruh Kalimantan Selatan dengan dukungan cabang resmi PT. DST di Banjarmasin.',
    highlights: [
      'Transit cepat 2–3 hari via kapal Ferry Ro-Ro',
      'Kantor cabang & gudang penerimaan resmi di Banjarmasin',
      'Tersedia penerusan ke Banjarbaru, Martapura, hingga Palangkaraya',
    ],
  },
  {
    slug: 'surabaya-balikpapan',
    origin: 'Surabaya',
    destination: 'Balikpapan',
    island: 'Kalimantan',
    vesselType: 'Kapal Ro-Ro & Kontainer FCL/LCL',
    estimatedDays: '3 – 4 Hari',
    minWeight: 'Min. 50 Kg / Kubikasi / Borongan',
    startingRateLabel: null,
    summary:
      'Pengiriman kargo industri, material konstruksi, dan barang dagangan dari Surabaya ke Balikpapan serta wilayah penyangga IKN Kalimantan Timur.',
    highlights: [
      'Mendukung kebutuhan logistik proyek & perusahaan di Kalimantan Timur',
      'Pilihan tarif berdasarkan berat, volume CBM, atau borongan',
      'Pelacakan nomor resi pengiriman secara online setiap tahap pengiriman',
    ],
  },
  {
    slug: 'surabaya-samarinda',
    origin: 'Surabaya',
    destination: 'Samarinda',
    island: 'Kalimantan',
    vesselType: 'Kapal Ro-Ro & Trucking Lanjutan',
    estimatedDays: '4 – 5 Hari',
    minWeight: 'Min. 50 Kg / Kubikasi / Borongan',
    startingRateLabel: null,
    summary:
      'Jasa ekspedisi kargo dari Surabaya menuju Samarinda dan sekitarnya dengan penanganan aman dari penjemputan hingga bukti serah terima barang.',
    highlights: [
      'Pengiriman door-to-door maupun port-to-door',
      'Cocok untuk sparepart, mesin, grosir, dan barang proyek',
      'Konsultasi jadwal kapal langsung bersama tim marketing',
    ],
  },
  {
    slug: 'surabaya-manado',
    origin: 'Surabaya',
    destination: 'Manado',
    island: 'Sulawesi',
    vesselType: 'Kapal Kontainer & Kargo Laut',
    estimatedDays: '5 – 7 Hari',
    minWeight: 'Min. 50 Kg / Kubikasi / Borongan',
    startingRateLabel: null,
    summary:
      'Layanan pengiriman barang dan kargo komersial dari Surabaya menuju Manado, Bitung, dan wilayah Sulawesi Utara via jalur laut terjadwal.',
    highlights: [
      'Penanganan packing aman untuk pelayaran jarak jauh',
      'Opsi pengiriman LCL hemat maupun kontainer penuh FCL',
      'Status pengiriman dapat dipantau real-time via nomor resi pengiriman',
    ],
  },
  {
    slug: 'surabaya-palu',
    origin: 'Surabaya',
    destination: 'Palu',
    island: 'Sulawesi',
    vesselType: 'Kapal Ro-Ro / Kontainer & Lanjutan',
    estimatedDays: '5 – 6 Hari',
    minWeight: 'Min. 50 Kg / Kubikasi / Borongan',
    startingRateLabel: null,
    summary:
      'Pengiriman kargo antar pulau dari Surabaya ke Palu dan Sulawesi Tengah dengan koordinasi langsung melalui hub Surabaya dan cabang Makassar.',
    highlights: [
      'Jaringan distribusi Sulawesi yang terkoneksi dengan cabang Makassar',
      'Melayani pengiriman barang berat, suku cadang, hingga pindahan',
      'Bukti serah terima barang (POD) dan resi pengiriman terdokumentasi rapi',
    ],
  },
  {
    slug: 'surabaya-kendari',
    origin: 'Surabaya',
    destination: 'Kendari',
    island: 'Sulawesi',
    vesselType: 'Kapal Kontainer & Kargo Laut',
    estimatedDays: '5 – 7 Hari',
    minWeight: 'Min. 50 Kg / Kubikasi / Borongan',
    startingRateLabel: null,
    summary:
      'Ekspedisi Surabaya ke Kendari dan Sulawesi Tenggara untuk kebutuhan distribusi dagang, pertambangan, maupun logistik perusahaan.',
    highlights: [
      'Mendukung pengiriman alat teknik, material, dan kargo curah ringan',
      'Penawaran harga kompetitif untuk pengiriman rutin B2B',
      'Dukungan administrasi invoice penagihan yang rapi dan transparan',
    ],
  },
  {
    slug: 'surabaya-pontianak',
    origin: 'Surabaya',
    destination: 'Pontianak',
    island: 'Kalimantan',
    vesselType: 'Kapal Ro-Ro & Kontainer',
    estimatedDays: '4 – 5 Hari',
    minWeight: 'Min. 50 Kg / Kubikasi / Borongan',
    startingRateLabel: null,
    summary:
      'Jasa kirim kargo dari Surabaya tujuan Pontianak dan Kalimantan Barat via kapal laut dengan estimasi terukur dan monitoring status online.',
    highlights: [
      'Jadwal pelayaran rutin dari Pelabuhan Tanjung Perak',
      'Bisa kirim barang retail min. 50 kg, kubikasi, maupun borongan',
      'Tim marketing siap membantu hitung estimasi biaya di awal',
    ],
  },
];

export const DST_PROCESS_STEPS = [
  {
    step: '01',
    title: 'Konsultasi via WhatsApp Marketing',
    desc: 'Infokan jenis barang, perkiraan berat/dimensi, dan kota tujuan. Tim kami langsung berikan penawaran tarif & jadwal kapal terdekat.',
  },
  {
    step: '02',
    title: 'Penjemputan atau Antar ke Gudang',
    desc: 'Barang dapat dijemput armada kami di area Surabaya/sekitarnya atau diantar langsung ke gudang kantor pusat Jl. Pesapen Kali No. 31.',
  },
  {
    step: '03',
    title: 'Terbit Resi Pengiriman & Pelayaran Terjadwal',
    desc: 'Barang didata, dimuat ke armada/kapal sesuai jadwal, dan Anda menerima nomor resi pengiriman untuk memantau status secara online.',
  },
  {
    step: '04',
    title: 'Barang Tiba & Serah Terima (POD)',
    desc: 'Setibanya di cabang tujuan, barang diantar ke penerima dengan bukti serah terima barang (POD) yang terdokumentasi rapi.',
  },
];

export const DST_FAQS: ComproFaq[] = [
  {
    question: 'Rute mana saja yang menjadi spesialisasi PT. Duta Sarana Transportasi?',
    answer:
      'Kami berfokus pada pengiriman ekspedisi lintas Kalimantan (Banjarmasin, Balikpapan, Samarinda, Pontianak, dll.) dan Sulawesi (Makassar, Manado, Palu, Kendari, dll.) dari Surabaya menggunakan Kapal Ferry Ro-Ro dan Kontainer, didukung kantor cabang resmi di Surabaya, Makassar, dan Banjarmasin.',
  },
  {
    question: 'Bagaimana perhitungan biaya pengiriman: per Kg, Kubikasi (CBM), atau Borongan?',
    answer:
      'Kami fleksibel menyesuaikan karakteristik barang Anda. Barang padat dihitung berdasarkan berat (Kg), barang berukuran besar namun ringan dihitung berdasarkan volume/kubikasi (CBM), dan tersedia skema Borongan khusus untuk muatan proyek atau pindahan.',
  },
  {
    question: 'Bagaimana cara melacak posisi kiriman saya?',
    answer:
      'Anda cukup memasukkan nomor resi pengiriman pada kolom Lacak Resi di halaman utama website ini. Sistem kami terhubung langsung dengan operasional sehingga status perjalanan kargo tampil secara real-time.',
  },
  {
    question: 'Apakah melayani penjemputan barang dan pengiriman untuk perusahaan (B2B)?',
    answer:
      'Ya, kami melayani penjemputan barang di area Surabaya dan sekitarnya serta mendukung kerja sama rutin perusahaan (B2B) lengkap dengan termin pembayaran (TOP), faktur/invoice resmi, dan bukti serah terima (POD).',
  },
  {
    question: 'Apakah tersedia layanan pengiriman kendaraan dan alat berat?',
    answer:
      'Ya, kami melayani pengiriman mobil, sepeda motor, kendaraan operasional, hingga alat berat menggunakan kapal cepat Ro-Ro dengan prosedur pengamanan standar pelayaran.',
  },
];

export const BLOG_CATEGORIES = [
  'Berita Logistik',
  'Info Rute & Tarif',
  'Tips Pengiriman',
  'Regulasi',
] as const;

export function getRouteBySlug(slug: string): ComproRoute | undefined {
  return DST_ROUTES.find((r) => r.slug === slug);
}
