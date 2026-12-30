// Static directory of PT DENSO Indonesia plants, offices, and regional training hubs with GPS coords.
export const DENSO_LOCATIONS = [
  {
    id: 'sunter-plant',
    name: 'PT Denso Indonesia - Head Office & Sunter Plant',
    shortName: 'Plant 1 Sunter (Head Office)',
    category: 'Kantor Pusat & Pabrik Manufaktur 1',
    city: 'Jakarta Utara',
    province: 'DKI Jakarta',
    address:
      'Jl. Gaya Motor I No. 6, Sunter II, Kel. Sungai Bambu, Kec. Tanjung Priok, Kota Jakarta Utara, DKI Jakarta 14330',
    phone: '(021) 651-2279',
    fax: '(021) 651-2280',
    email: 'info@denso.co.id',
    operatingHours: 'Senin - Jumat, 07:30 - 16:30 WIB',
    coordinates: {
      lat: -6.1362,
      lng: 106.8834,
    },
    googleQuery: 'PT Denso Indonesia Sunter Plant Jl. Gaya Motor 1 No. 6 Jakarta Utara',
    description:
      'Kantor pusat dan fasilitas manufaktur pertama PT DENSO Indonesia yang memproduksi sistem AC mobil (Air Conditioning), kompresor, busi (spark plug), dan komponen kelistrikan kendaraan terkemuka.',
    highlights: [
      'Kantor Pusat Administrasi & HR Training Center',
      'Lini Manufaktur AC Mobil & Kompresor',
      'Pusat Riset & Pengujian Komponen Denso',
    ],
  },
  {
    id: 'bekasi-plant',
    name: 'PT Denso Indonesia - Bekasi Plant (Head Office Cikarang)',
    shortName: 'Plant 2 Bekasi (MM2100)',
    category: 'Pabrik Manufaktur Utama 2',
    city: 'Bekasi',
    province: 'Jawa Barat',
    address:
      'Jl. Kalimantan Blok E 1-2 No. 2, Kawasan Industri MM2100, Kel. Gandamekar, Kec. Cikarang Barat, Kab. Bekasi, Jawa Barat 17520',
    phone: '(021) 898-0303',
    fax: '(021) 898-0606',
    email: 'corporate.cikarang@denso.co.id',
    operatingHours: 'Senin - Jumat, 07:30 - 16:30 WIB',
    coordinates: {
      lat: -6.3048,
      lng: 107.0988,
    },
    googleQuery: 'PT Denso Indonesia Bekasi Plant Jl Kalimantan Blok E Kawasan Industri MM2100 Cikarang Barat',
    description:
      'Fasilitas manufaktur modern berskala besar di Kawasan Industri MM2100 yang memproduksi radiator otomotif, Electronic Control Unit (ECU), starter, alternator, dan filter udara mesin dengan standar otomotif internasional.',
    highlights: [
      'Pusat Produksi Radiator & Heat Exchanger',
      'Fasilitas Manufaktur Engine Electrical & ECU',
      'Denso Technical Training Center Cikarang',
    ],
  },
  {
    id: 'fajar-plant',
    name: 'PT Denso Indonesia - Fajar Plant (Plant 3)',
    shortName: 'Plant 3 Fajar (MM2100)',
    category: 'Pabrik Manufaktur Presisi 3',
    city: 'Bekasi',
    province: 'Jawa Barat',
    address:
      'Jl. Selayar III Blok K-2, Kawasan Industri MM2100, Kel. Cikedokan, Kec. Cikarang Barat, Kab. Bekasi, Jawa Barat 17530',
    phone: '(021) 898-1288',
    fax: '(021) 898-1289',
    email: 'fajar.plant@denso.co.id',
    operatingHours: 'Senin - Jumat, 07:30 - 16:30 WIB',
    coordinates: {
      lat: -6.3125,
      lng: 107.1122,
    },
    googleQuery: 'Denso Indonesia Fajar Plant Jl. Selayar III Kawasan Industri MM2100 Cikarang Barat',
    description:
      'Pabrik ketiga yang memfokuskan produksi pada komponen injeksi bahan bakar bertekanan tinggi (diesel common rail & gasoline direct injection), sensor emisi, dan instrumen presisi otomotif.',
    highlights: [
      'Pusat Komponen Injeksi Diesel Common Rail & Sensor Emisi',
      'Penerapan Smart Factory Otomasi Presisi Tinggi',
      'Laboratorium Kalibrasi Komponen Berstandar Global',
    ],
  },
  {
    id: 'sales-indonesia',
    name: 'PT Denso Sales Indonesia (DSIA)',
    shortName: 'Denso Sales Indonesia (DSIA)',
    category: 'Pusat Distribusi & Layanan Purna Jual',
    city: 'Jakarta Utara',
    province: 'DKI Jakarta',
    address:
      'Jl. Gaya Motor I No. 6, Sunter II, Kel. Sungai Bambu, Kec. Tanjung Priok, Kota Jakarta Utara, DKI Jakarta 14330',
    phone: '(021) 651-2279',
    fax: '(021) 651-4040',
    email: 'sales-support@denso.co.id',
    operatingHours: 'Senin - Jumat, 08:00 - 17:00 WIB',
    coordinates: {
      lat: -6.1365,
      lng: 106.884,
    },
    googleQuery: 'PT Denso Sales Indonesia Jl. Gaya Motor 1 No. 6 Sunter II Jakarta Utara',
    description:
      'Entitas yang bertanggung jawab penuh atas jaringan distribusi suku cadang asli Denso, sertifikasi bengkel mitra, layanan purna jual, dan program pelatihan teknisi AC serta injeksi di seluruh nusantara.',
    highlights: [
      'Jaringan Distribusi Suku Cadang Asli se-Indonesia',
      'Pusat Sertifikasi & Pelatihan Mitra Bengkel Resmi',
      'Layanan Garansi & Konsultasi Teknis Pelanggan',
    ],
  },
  {
    id: 'surabaya-hub',
    name: 'Denso Regional Center & Training Hub Surabaya',
    shortName: 'Regional Hub Surabaya (Jawa Timur & Indonesia Timur)',
    category: 'Hub Regional & Pusat Pelatihan Teknis',
    city: 'Surabaya',
    province: 'Jawa Timur',
    address: 'Area Kawasan Industri Rungkut / Jl. Panjang Jiwo, Kota Surabaya, Jawa Timur 60299',
    phone: '(031) 843-1288',
    fax: '(031) 843-1289',
    email: 'surabaya.hub@denso.co.id',
    operatingHours: 'Senin - Jumat, 08:00 - 16:30 WIB; Sabtu, 08:00 - 12:00 WIB',
    coordinates: {
      lat: -7.3186,
      lng: 112.7562,
    },
    googleQuery: 'Denso Service Dealer Surabaya Jl Panjang Jiwo Surabaya Jawa Timur',
    description:
      'Pusat operasional distribusi dan pelatihan teknis berkala untuk wilayah Jawa Timur, Bali, Nusa Tenggara, hingga Indonesia Timur, melayani pelatihan servis sistem AC bus, truk, dan kendaraan penumpang.',
    highlights: [
      'Hub Logistik & Distribusi Jawa Timur & Bali',
      'Fasilitas Workshop Training AC Bus & Truk Denso',
      'Pusat Layanan Uji Emisi & Kalibrasi Suku Cadang',
    ],
  },
  {
    id: 'semarang-hub',
    name: 'Denso Regional Center & Authorized Service Semarang',
    shortName: 'Regional Hub Semarang (Jawa Tengah & DIY)',
    category: 'Hub Regional & Service Partner Center',
    city: 'Semarang',
    province: 'Jawa Tengah',
    address: 'Jl. Gajahmada No. 108 / Jl. Yos Sudarso No. 7, Kota Semarang, Jawa Tengah 50133',
    phone: '(024) 354-8890',
    fax: '(024) 354-8891',
    email: 'semarang.hub@denso.co.id',
    operatingHours: 'Senin - Jumat, 08:00 - 16:30 WIB',
    coordinates: {
      lat: -6.9826,
      lng: 110.4208,
    },
    googleQuery: 'Denso Service Dealer Jl Gajahmada Semarang Jawa Tengah',
    description:
      'Pusat koordinasi jaringan bengkel rekanan resmi Denso untuk wilayah Jawa Tengah dan D.I. Yogyakarta, menyediakan fasilitas pelatihan teknisi AC mobil dan sistem bahan bakar diesel modern.',
    highlights: [
      'Pusat Pelatihan Teknisi AC & Diesel Jawa Tengah',
      'Penyediaan Suku Cadang Resmi Wilayah Pantura & Jogja',
      'Fasilitas Sertifikasi Standar Layanan Denso',
    ],
  },
  {
    id: 'medan-hub',
    name: 'Denso Regional Center & Service Partner Medan',
    shortName: 'Regional Hub Medan (Pulau Sumatera)',
    category: 'Hub Regional & Technical Hub Sumatera',
    city: 'Medan',
    province: 'Sumatera Utara',
    address: 'Jl. Gagak Hitam (Ringroad) No. 7, Sei Sikambing B, Kec. Medan Sunggal, Kota Medan, Sumatera Utara 20122',
    phone: '(061) 845-6670',
    fax: '(061) 845-6671',
    email: 'medan.hub@denso.co.id',
    operatingHours: 'Senin - Jumat, 08:00 - 16:30 WIB; Sabtu, 08:00 - 12:00 WIB',
    coordinates: {
      lat: 3.5786,
      lng: 98.6325,
    },
    googleQuery: 'Denso Service AC Mobil Jl Gagak Hitam Medan Sumatera Utara',
    description:
      'Pusat logistik regional dan workshop pelatihan teknis Denso untuk pulau Sumatera, mendukung peningkatan keahlian teknisi bengkel resmi, armada komersial, dan pelanggan otomotif.',
    highlights: [
      'Technical Support & Pelatihan Berkala Teknisi Sumatera',
      'Depo Suku Cadang Asli & Layanan Garansi Regional',
      'Dukungan Teknis Khusus Armada Transportasi & Logistik',
    ],
  },
];

export const MAP_VIEW_MODES = [
  {
    id: 'satellite',
    label: '3D Satelit Perspektif',
    modeParam: 'k',
    hint: 'Tampilan citra satelit resolusi tinggi dengan kontur bangunan 3D',
  },
  {
    id: 'hybrid',
    label: 'Peta Hybrid (Bumi & Jalan)',
    modeParam: 'h',
    hint: 'Kombinasi foto satelit dengan garis jalan dan penanda nama lokasi',
  },
  {
    id: 'roadmap',
    label: 'Peta Standar (Vektor)',
    modeParam: 'm',
    hint: 'Peta grafis jalan bersih dengan navigasi rute yang jelas',
  },
];

// Builds a Google Maps iframe embed URL centered on the location's coordinates and view mode.
export function buildGoogleMapsEmbedUrl(location, viewMode = 'satellite', zoom = 17) {
  const mode = MAP_VIEW_MODES.find((m) => m.id === viewMode)?.modeParam || 'k';
  const lat = location?.coordinates?.lat || -6.1362;
  const lng = location?.coordinates?.lng || 106.8834;
  return `https://maps.google.com/maps?q=${lat},${lng}&hl=id&t=${mode}&z=${zoom}&ie=UTF8&iwloc=&output=embed`;
}

// Builds a direct Google Maps search link for opening the facility in a new tab.
export function buildGoogleMapsDirectUrl(location) {
  const query = encodeURIComponent(location.googleQuery || `${location.name} ${location.address}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}
