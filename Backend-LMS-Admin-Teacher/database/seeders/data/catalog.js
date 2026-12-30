'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const PDFDocument = require('pdfkit');
const sharp = require('sharp');

const QA_DEPT = 'Quality Assurance';
const ALL_DIVISIONS = 'Semua Divisi';
const FONT_HELVETICA_BOLD = 'Helvetica-Bold';

const staff = [
  {
    npk: '100001',
    name: 'Hendra Wijaya',
    email: 'hendra.wijaya@denso-lms.co.id',
    role: 'admin',
    department: 'IT & Digitalisasi',
    position: 'Administrator',
    phone: '08118001001',
    birthDate: '1988-04-12',
    birthPlace: 'Jakarta',
    plant: 'Sunter',
  },
  {
    npk: '100002',
    name: 'Dewi Lestari',
    email: 'dewi.lestari@denso-lms.co.id',
    role: 'admin',
    department: 'HRD & GA',
    position: 'Manager',
    phone: '08118001002',
    birthDate: '1986-09-18',
    birthPlace: 'Bandung',
    plant: 'Bekasi',
  },
  {
    npk: '200001',
    name: 'Rini Kusumawardani',
    email: 'rini.kusuma@denso-lms.co.id',
    role: 'reviewer',
    department: 'HRD & GA',
    position: 'HRD Staff',
    phone: '08118002001',
    birthDate: '1991-08-23',
    birthPlace: 'Bekasi',
    plant: 'Bekasi',
  },
  {
    npk: '200002',
    name: 'Agung Santoso',
    email: 'agung.santoso@denso-lms.co.id',
    role: 'reviewer',
    department: QA_DEPT,
    position: 'QA Staff',
    phone: '08118002002',
    birthDate: '1987-02-14',
    birthPlace: 'Surabaya',
    plant: 'Fajar',
  },
  {
    npk: '300001',
    name: 'Raka Pratama',
    email: 'raka.pratama@denso-lms.co.id',
    role: 'teacher',
    department: 'HSE & Safety',
    position: 'Safety Officer',
    phone: '08118003001',
    birthDate: '1989-11-05',
    birthPlace: 'Bandung',
    plant: 'Fajar',
  },
  {
    npk: '300002',
    name: 'Maya Anggraini',
    email: 'maya.anggraini@denso-lms.co.id',
    role: 'teacher',
    department: QA_DEPT,
    position: 'Supervisor',
    phone: '08118003002',
    birthDate: '1990-05-21',
    birthPlace: 'Jakarta',
    plant: 'Bekasi',
  },
  {
    npk: '300003',
    name: 'Fajar Nugroho',
    email: 'fajar.nugroho@denso-lms.co.id',
    role: 'teacher',
    department: 'Engineering',
    position: 'Process Engineer',
    phone: '08118003003',
    birthDate: '1988-12-09',
    birthPlace: 'Semarang',
    plant: 'Sunter',
  },
];

const students = [
  { npk: '400001', name: 'Dina Rahmawati', department: 'Produksi', position: 'Operator' },
  { npk: '400002', name: 'Bima Prasetyo', department: QA_DEPT, position: 'QC Inspector' },
  { npk: '400003', name: 'Sari Wulandari', department: 'Engineering', position: 'Process Engineer' },
  { npk: '400004', name: 'Rizky Ramadhan', department: 'Produksi', position: 'Operator' },
  { npk: '400005', name: 'Nadia Putri', department: 'PPIC & Warehouse', position: 'Warehouse Staff' },
  { npk: '400006', name: 'Ilham Saputra', department: 'Engineering', position: 'Process Engineer' },
  { npk: '400007', name: 'Putri Maharani', department: QA_DEPT, position: 'QA Staff' },
  { npk: '400008', name: 'Arif Hidayat', department: 'Produksi', position: 'Line Leader' },
  { npk: '400009', name: 'Lina Marlina', department: 'PPIC & Warehouse', position: 'Warehouse Staff' },
  { npk: '400010', name: 'Yoga Mahendra', department: 'Maintenance', position: 'Mechanical Technician' },
  { npk: '400011', name: 'Citra Permata', department: 'HSE & Safety', position: 'Safety Officer' },
  { npk: '400012', name: 'Bagas Kurniawan', department: 'Maintenance', position: 'Electrical Technician' },
  { npk: '400013', name: 'Ratna Sari', department: 'Produksi', position: 'Supervisor' },
  { npk: '400014', name: 'Dimas Setiawan', department: 'IT & Digitalisasi', position: 'IT Staff' },
  { npk: '400015', name: 'Wulan Oktaviani', department: 'HRD & GA', position: 'HRD Staff' },
];

// 12 Courses: 10 published (synced to Student MySQL) + 1 pending_review + 1 draft for workflow queues.
const courseSpecs = [
  {
    code: 'DX-K3-001',
    title: 'Keselamatan Kerja Manufaktur & LOTO (OSHA 1910.147)',
    category: 'Wajib',
    targetDivision: ALL_DIVISIONS,
    scope: 'all',
    reviewStatus: 'published',
    reviewerNpk: '200001',
    trainerNpk: '300001',
    palette: ['#7f1d1d', '#b91c1c', '#fca5a5'],
    videoUrl: 'https://www.youtube.com/watch?v=n1gWyBOn4OM',
    videoTitle: 'Prosedur Langkah Demi Langkah Lockout / Tagout (LOTO)',
    summary:
      'Standar wajib K3 manufaktur mencakup penggunaan APD, identifikasi sumber energi berbahaya, dan 6 langkah baku Lockout/Tagout (LOTO) sesuai OSHA 1910.147.',
    objectives: [
      'Mengidentifikasi 5 jenis energi berbahaya (listrik, pneumatik, hidrolik, termal, gravitasi).',
      'Melaksanakan 6 langkah isolasi energi LOTO dan verifikasi Zero Energy State.',
      'Menerapkan inspeksi APD wajib sebelum memasuki lini produksi.',
    ],
    checklist: [
      'Matikan mesin melalui panel kontrol normal',
      'Isolasi breaker listrik & valve tekanan utama',
      'Pasang gembok LOTO pribadi & tag identitas',
      'Uji tombol start untuk memastikan Zero Energy State',
    ],
  },
  {
    code: 'DX-QA-002',
    title: 'Pengendalian Kualitas & Implementasi 5S Area Kerja',
    category: 'Wajib',
    targetDivision: ALL_DIVISIONS,
    scope: 'all',
    reviewStatus: 'published',
    reviewerNpk: '200002',
    trainerNpk: '300002',
    palette: ['#1e3a5f', '#2563eb', '#93c5fd'],
    videoUrl: 'https://www.youtube.com/watch?v=ctkjvss98nM',
    videoTitle: 'Masterclass 5S Lean di Lantai Produksi',
    summary:
      'Pembekalan pengendalian mutu berbasis Built-in Quality dan penerapan 5 pilar 5S (Seiri, Seiton, Seiso, Seiketsu, Shitsuke) untuk menjaga lingkungan kerja bebas defect.',
    objectives: [
      'Memahami prinsip Jangan Terima, Jangan Buat, Jangan Kirim Defect.',
      'Melakukan Red Tagging (Seiri) dan Shadow Board (Seiton) di stasiun kerja.',
      'Melaksanakan audit 5S harian lintas shift secara konsisten.',
    ],
    checklist: [
      'Pisahkan barang perlu dan tidak perlu (Red Tag)',
      'Kembalikan alat ke shadow board berlabel',
      'Bersihkan mesin sambil inspeksi kebocoran',
      'Catat skor audit harian di papan kontrol visual',
    ],
  },
  {
    code: 'DX-LEAN-003',
    title: 'Lean Manufacturing & Siklus Kaizen PDCA',
    category: 'Pilihan',
    targetDivision: 'Produksi',
    scope: 'all',
    reviewStatus: 'published',
    reviewerNpk: '200001',
    trainerNpk: '300003',
    palette: ['#064e3b', '#047857', '#6ee7b7'],
    videoUrl: 'https://www.youtube.com/watch?v=lr7xACh6xvA',
    videoTitle: 'Kaizen, PDCA & Eliminasi Pemborosan (Muda)',
    summary:
      'Metodologi Lean Manufacturing untuk mengidentifikasi 7+1 pemborosan (Muda), pemetaan Value Stream (VSM), serta eksekusi perbaikan berkelanjutan dengan siklus PDCA.',
    objectives: [
      'Mengenali 7+1 jenis pemborosan di lantai produksi dan logistik.',
      'Menyusun analisis akar masalah menggunakan 5-Why dan Fishbone.',
      'Menjalankan proyek Kaizen PDCA dan standardisasi hasil perbaikan.',
    ],
    checklist: [
      'Observasi langsung di Gemba selama 30 menit',
      'Kelompokkan aktivitas Value-Added vs Non-Value-Added',
      'Susun hipotesis perbaikan pada tahap Plan',
      'Validasi hasil sebelum standardisasi (Act)',
    ],
  },
  {
    code: 'DX-PLC-004',
    title: 'Otomasi Industri & Safety Light Curtain (ISO 13849)',
    category: 'Pilihan',
    targetDivision: 'Engineering',
    scope: 'specific',
    targetStudents: ['400003', '400006', '400010', '400012', '400014'],
    reviewStatus: 'published',
    reviewerNpk: '200002',
    trainerNpk: '300003',
    palette: ['#172554', '#1d4ed8', '#60a5fa'],
    videoUrl: 'https://www.youtube.com/watch?v=jjiUkTd58Jo',
    videoTitle: 'Cara Kerja Safety Light Curtain, Sinyal OSSD & Safety PLC',
    summary:
      'Pelatihan teknis bagi tim Engineering dan Maintenance mengenai arsitektur Safety PLC, sensor optik/induktif, sinyal dual-channel OSSD, dan verifikasi safety light curtain.',
    objectives: [
      'Memahami prinsip kerja pemancar/penerima Light Curtain dan sinyal OSSD.',
      'Menghitung jarak aman pemasangan tirai cahaya berdasarkan waktu henti mesin.',
      'Melakukan pengujian fungsi interlock sebelum serah terima produksi.',
    ],
    checklist: [
      'Verifikasi dual-channel OSSD pada modul Safety Relay',
      'Uji test rod pada zona atas, tengah, dan bawah',
      'Pastikan lampu indikator hijau/merah merespons instan',
      'Dokumentasikan hasil uji di log maintenance',
    ],
  },
  {
    code: 'DX-MNT-005',
    title: 'Autonomous Maintenance & TPM (Jishu Hozen)',
    category: 'Wajib',
    targetDivision: ALL_DIVISIONS,
    scope: 'all',
    reviewStatus: 'published',
    reviewerNpk: '200001',
    trainerNpk: '300003',
    palette: ['#451a03', '#b45309', '#fcd34d'],
    videoUrl: 'https://www.youtube.com/watch?v=mUf0sJNZxOQ',
    videoTitle: '7 Langkah Autonomous Maintenance (Jishu Hozen) TPM',
    summary:
      'Penerapan 8 pilar TPM dengan fokus pada Autonomous Maintenance (Jishu Hozen) agar operator mampu mendeteksi keabnormalan mesin sejak dini dan mencegah unplanned breakdown.',
    objectives: [
      'Memahami konsep Cleaning with Meaning sebagai langkah awal inspeksi.',
      'Memasang Fuguai Tag (kartu temuan keabnormalan) pada titik kritis mesin.',
      'Menyusun standar CIL (Cleaning, Inspection, Lubrication) harian.',
    ],
    checklist: [
      'Periksa level oli hidrolik dan pelumas',
      'Deteksi suara, getaran, atau suhu abnormal',
      'Pasang kartu merah/putih pada temuan Fuguai',
      'Kencangkan baut pengaman yang kendor',
    ],
  },
  {
    code: 'DX-FMEA-006',
    title: 'Process FMEA (AIAG-VDA) & Mitigasi Risiko',
    category: 'Pilihan',
    targetDivision: QA_DEPT,
    scope: 'specific',
    targetStudents: ['400002', '400003', '400007', '400013'],
    reviewStatus: 'published',
    reviewerNpk: '200002',
    trainerNpk: '300002',
    palette: ['#1e293b', '#475569', '#94a3b8'],
    videoUrl: 'https://www.youtube.com/watch?v=1NGhJSuhA4w',
    videoTitle: 'Panduan Step-by-Step Process FMEA (PFMEA)',
    summary:
      'Analisis mode kegagalan proses (PFMEA) berbasis standar harmonisasi AIAG-VDA untuk memprioritaskan tindakan pencegahan (Prevention) sebelum cacat mencapai pelanggan.',
    objectives: [
      'Menyusun struktur proses, fungsi, dan failure mode secara sistematis.',
      'Menilai Severity, Occurrence, Detection serta Action Priority (AP).',
      'Menetapkan Control Plan dan Poka-Yoke dari item prioritas tinggi.',
    ],
    checklist: [
      'Petakan seluruh langkah proses di PFMEA worksheet',
      'Tentukan Severity berdasarkan dampak ke customer/plant',
      'Prioritaskan Prevention Control dibanding Detection',
      'Tinjau ulang AP setelah implementasi perbaikan',
    ],
  },
  {
    code: 'DX-POKA-007',
    title: 'Poka-Yoke (Error Proofing) di Lini Perakitan',
    category: 'Wajib',
    targetDivision: ALL_DIVISIONS,
    scope: 'all',
    reviewStatus: 'published',
    reviewerNpk: '200001',
    trainerNpk: '300002',
    palette: ['#881337', '#be123c', '#fda4af'],
    videoUrl: 'https://www.youtube.com/watch?v=hGIRCAVXmKE',
    videoTitle: 'Konsep & Contoh Nyata Poka-Yoke Error Proofing',
    summary:
      'Teknik pencegahan kesalahan manusia (human error) di lini perakitan melalui desain jig asimetris, sensor kehadiran part, dan mekanisme shutdown otomatis.',
    objectives: [
      'Membedakan metode Control, Warning, dan Contact Poka-Yoke.',
      'Mengidentifikasi titik rawan kesalahan pemasangan atau salah komponen.',
      'Memverifikasi efektivitas Poka-Yoke menggunakan master sample NG setiap awal shift.',
    ],
    checklist: [
      'Lakukan uji Master NG (Red Rabbit) sebelum produksi',
      'Pastikan sensor menghentikan siklus jika part terbalik',
      'Catat hasil verifikasi Poka-Yoke di checksheet',
      'Laporkan segera jika sensor gagal mendeteksi NG',
    ],
  },
  {
    code: 'DX-SPC-008',
    title: 'Statistical Process Control (SPC) & Cp/Cpk',
    category: 'Pilihan',
    targetDivision: QA_DEPT,
    scope: 'specific',
    targetStudents: ['400002', '400003', '400007', '400014'],
    reviewStatus: 'published',
    reviewerNpk: '200002',
    trainerNpk: '300002',
    palette: ['#134e4a', '#0f766e', '#5eead4'],
    videoUrl: 'https://www.youtube.com/watch?v=mp_weUOJsQc',
    videoTitle: 'Memahami Control Chart X-bar R & Kapabilitas Cp/Cpk',
    summary:
      'Pengendalian proses statistik menggunakan peta kendali X-bar R dan P-chart untuk membedakan variasi alami (common cause) dan variasi khusus (special cause).',
    objectives: [
      'Membaca peta kendali X-bar R dan mendeteksi sinyal out-of-control.',
      'Menghitung indeks kapabilitas proses Cp dan Cpk (target >= 1.33).',
      'Mengambil tindakan korektif berbasis data statistik sebelum terjadi scrap.',
    ],
    checklist: [
      'Ambil sampel subgrup sesuai frekuensi Control Plan',
      'Plot nilai rata-rata dan range pada peta kendali',
      'Periksa aturan Nelson/Western Electric bila ada tren',
      'Hitung ulang Cpk setelah penyetelan mesin',
    ],
  },
  {
    code: 'DX-6SIG-009',
    title: 'Lean Six Sigma Yellow Belt: Metodologi DMAIC',
    category: 'Pilihan',
    targetDivision: 'Engineering',
    scope: 'all',
    reviewStatus: 'published',
    reviewerNpk: '200001',
    trainerNpk: '300002',
    palette: ['#312e81', '#4338ca', '#a5b4fc'],
    videoUrl: 'https://www.youtube.com/watch?v=1I8CiseE3VQ',
    videoTitle: 'Pengenalan Lengkap Metodologi Six Sigma DMAIC',
    summary:
      'Pelatihan terstruktur pemecahan masalah kompleks berbasis data melalui 5 fase DMAIC (Define, Measure, Analyze, Improve, Control) untuk menurunkan variasi proses.',
    objectives: [
      'Menyusun Project Charter dan SIPOC pada fase Define.',
      'Melakukan validasi sistem pengukuran (MSA / Gage R&R) pada fase Measure.',
      'Mengunci hasil perbaikan pada fase Control menggunakan SOP dan SPC.',
    ],
    checklist: [
      'Definisikan metrik CTQ (Critical to Quality)',
      'Kumpulkan data baseline yang valid',
      'Verifikasi akar masalah dengan uji hipotesis',
      'Implementasikan rencana kontrol jangka panjang',
    ],
  },
  {
    code: 'DX-ISO9-010',
    title: 'Sistem Manajemen Mutu ISO 9001:2015 & IATF 16949',
    category: 'Wajib',
    targetDivision: ALL_DIVISIONS,
    scope: 'all',
    reviewStatus: 'published',
    reviewerNpk: '200002',
    trainerNpk: '300001',
    palette: ['#0c4a6e', '#0369a1', '#7dd3fc'],
    videoUrl: 'https://www.youtube.com/watch?v=aey2c0VsZNc',
    videoTitle: 'Klausul Inti ISO 9001 & Pendekatan Proses Otomotif',
    summary:
      'Pemahaman standar manajemen mutu ISO 9001:2015 dan persyaratan spesifik industri otomotif IATF 16949 terkait pengendalian dokumen, traceability, dan audit internal.',
    objectives: [
      'Memahami 7 prinsip manajemen mutu dan siklus PDCA berbasis risiko.',
      'Menjaga ketertelusuran (traceability) lot produksi dan status inspeksi.',
      'Menyiapkan bukti objektif yang rapi saat audit internal maupun eksternal.',
    ],
    checklist: [
      'Gunakan hanya dokumen kerja berstatus Terkendali (Controlled)',
      'Pastikan label status OK/NG/Hold terpasang jelas',
      'Catat nomor lot material pada kartu proses',
      'Tindak lanjuti temuan CAR sebelum tenggat waktu',
    ],
  },
  {
    code: 'DX-ERG-011',
    title: 'Ergonomi Kerja & Pencegahan MSDs di Lini Perakitan',
    category: 'Pilihan',
    targetDivision: 'Produksi',
    scope: 'all',
    reviewStatus: 'pending_review',
    reviewerNpk: '200001',
    trainerNpk: '300001',
    palette: ['#3f6212', '#4d7c0f', '#bef264'],
    videoUrl: 'https://www.youtube.com/watch?v=n1gWyBOn4OM',
    videoTitle: 'Pengenalan Ergonomi Kerja Industri',
    summary:
      'Menurunkan risiko cedera otot rangka (MSDs) melalui penyesuaian tinggi meja kerja, teknik angkat manual aman, dan rotasi kerja terencana.',
    objectives: [
      'Mengenali postur kerja berisiko tinggi di lini perakitan.',
      'Menerapkan teknik manual handling yang aman.',
      'Mengusulkan perbaikan stasiun kerja berbasis ergonomi.',
    ],
    checklist: [
      'Evaluasi sudut jangkauan tangan operator',
      'Cek ketersediaan anti-fatigue mat',
      'Pastikan beban angkat manual sesuai batas aman',
      'Dokumentasikan rotasi kerja tiap 2 jam',
    ],
  },
  {
    code: 'DX-ESD-012',
    title: 'Pengendalian ESD (Electrostatic Discharge) & Proteksi PCB',
    category: 'Pilihan',
    targetDivision: 'Engineering',
    scope: 'specific',
    targetStudents: ['400003', '400006', '400012'],
    reviewStatus: 'draft',
    reviewerNpk: null,
    trainerNpk: '300003',
    palette: ['#27272a', '#52525b', '#d4d4d8'],
    videoUrl: 'https://www.youtube.com/watch?v=jjiUkTd58Jo',
    videoTitle: 'Dasar Proteksi ESD di Area Perakitan Elektronik',
    summary:
      'Prosedur pencegahan kerusakan komponen elektronik akibat muatan elektrostatik melalui grounding mat, wrist strap, dan kemasan shielding.',
    objectives: [
      'Memahami mekanisme kerusakan laten akibat ESD.',
      'Menguji resistansi wrist strap dan ESD shoes setiap awal shift.',
      'Menangani PCB hanya di area EPA (ESD Protected Area).',
    ],
    checklist: [
      'Uji wrist strap pada tester harian',
      'Pastikan meja kerja terhubung ground',
      'Gunakan tray konduktif untuk transfer PCB',
      'Simpan catatan verifikasi EPA mingguan',
    ],
  },
];

function buildRichTextHtml(course, moduleIndex) {
  if (moduleIndex === 1) {
    return `
      <h3>Ringkasan Materi: ${course.title}</h3>
      <p>${course.summary}</p>
      <h4>Tujuan Pembelajaran</h4>
      <ul>${course.objectives.map((obj) => `<li>${obj}</li>`).join('')}</ul>
      <p>Tinjau video pelatihan dan dokumen SOP pada modul ini sebelum mengerjakan evaluasi.</p>
    `.trim();
  }
  return `
    <h3>Standar Implementasi &amp; Checklist Lapangan</h3>
    <p>Langkah verifikasi wajib di lantai produksi untuk <strong>${course.title}</strong>:</p>
    <table>
      <thead><tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr></thead>
      <tbody>${course.checklist.map((item, idx) => `<tr><td>${idx + 1}</td><td>${item}</td><td>Wajib Dipenuhi</td></tr>`).join('')}</tbody>
    </table>
  `.trim();
}

function generateMultiPagePdf(filePath, course, docTitle, moduleIndex) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
      info: { Title: docTitle, Author: 'DENSO LMS Training Center' },
    });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    doc.rect(0, 0, doc.page.width, 95).fill('#c8102e');
    doc
      .fillColor('#ffffff')
      .fontSize(10)
      .font(FONT_HELVETICA_BOLD)
      .text('PT DENSO MANUFACTURING INDONESIA  |  LEARNING MANAGEMENT SYSTEM', 50, 28);
    doc.fontSize(17).text(docTitle, 50, 48, { width: doc.page.width - 100 });

    doc.fillColor('#1e293b').fontSize(11).font(FONT_HELVETICA_BOLD).text(`Kode Course: ${course.code}`, 50, 120);
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#475569')
      .text(`Kategori: ${course.category}  |  Divisi: ${course.targetDivision}  |  Modul ${moduleIndex}`, 50, 138);
    doc
      .moveTo(50, 160)
      .lineTo(doc.page.width - 50, 160)
      .strokeColor('#cbd5e1')
      .stroke();

    doc.fillColor('#0f172a').font(FONT_HELVETICA_BOLD).fontSize(13).text('1. Latar Belakang & Ruang Lingkup', 50, 178);
    doc
      .font('Helvetica')
      .fontSize(10.5)
      .fillColor('#334155')
      .text(course.summary, 50, 200, { align: 'justify', lineGap: 4 });

    doc.fillColor('#0f172a').font(FONT_HELVETICA_BOLD).fontSize(13).text('2. Tujuan Kompetensi Peserta', 50, 275);
    let y = 298;
    course.objectives.forEach((obj, idx) => {
      doc
        .font(FONT_HELVETICA_BOLD)
        .fontSize(10.5)
        .fillColor('#c8102e')
        .text(`${idx + 1}.`, 50, y);
      doc
        .font('Helvetica')
        .fillColor('#334155')
        .text(obj, 70, y, { width: doc.page.width - 120, lineGap: 3 });
      y += 28;
    });

    doc.addPage();
    doc.rect(0, 0, doc.page.width, 60).fill('#25292e');
    doc
      .fillColor('#ffffff')
      .font(FONT_HELVETICA_BOLD)
      .fontSize(13)
      .text(`${course.code} - Checklist Verifikasi Lapangan`, 50, 22);
    let cy = 90;
    course.checklist.forEach((step, idx) => {
      doc.roundedRect(50, cy, doc.page.width - 100, 48, 6).fillAndStroke('#f8fafc', '#cbd5e1');
      doc
        .fillColor('#c8102e')
        .font(FONT_HELVETICA_BOLD)
        .fontSize(11)
        .text(`Langkah ${idx + 1}`, 64, cy + 10);
      doc
        .fillColor('#1e293b')
        .font('Helvetica')
        .fontSize(10.5)
        .text(step, 64, cy + 26, { width: doc.page.width - 140 });
      cy += 60;
    });
    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

// Generates crisp geometric SVG->WebP covers without text elements so Linux containers never render tofu glyphs.
async function generateCourseCoverWebP(coverDir, course, index) {
  const [c1, c2, accent] = course.palette || ['#1e293b', '#334155', '#94a3b8'];
  const offset = (index * 37) % 140;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
      <rect width="1280" height="720" fill="${c1}" />
      <polygon points="0,720 ${540 + offset},0 1280,0 1280,720" fill="${c2}" opacity="0.58" />
      <circle cx="${1030 - offset / 2}" cy="190" r="210" fill="${accent}" fill-opacity="0.16" />
      <circle cx="${240 + offset}" cy="600" r="240" fill="#ffffff" fill-opacity="0.06" />
      <rect x="76" y="76" width="112" height="10" rx="5" fill="${accent}" />
      <rect x="76" y="592" width="1128" height="2" fill="#ffffff" fill-opacity="0.22" />
      <rect x="76" y="620" width="220" height="10" rx="5" fill="#ffffff" fill-opacity="0.28" />
      <g transform="translate(880, 220)" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="6">
        <rect x="0" y="0" width="240" height="240" rx="36" />
        <rect x="44" y="44" width="152" height="152" rx="22" />
        <circle cx="120" cy="120" r="34" fill="${accent}" fill-opacity="0.25" stroke="${accent}" stroke-opacity="0.45" />
      </g>
    </svg>
  `;
  const digest = crypto.createHash('md5').update(`denso-lms-cover-v2-${course.code}`).digest('hex');
  const uuid = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-8${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
  const filename = `${uuid}.webp`;
  await sharp(Buffer.from(svg)).webp({ quality: 88 }).toFile(path.join(coverDir, filename));
  return `/courses/thumbnails/${filename}`;
}

async function buildCoursesWithMaterials(uploadDir, coverDir) {
  await fs.promises.mkdir(uploadDir, { recursive: true });
  await fs.promises.mkdir(coverDir, { recursive: true });
  const built = [];

  for (let i = 0; i < courseSpecs.length; i += 1) {
    const spec = courseSpecs[i];
    const sopFilename = `${spec.code}-SOP-Panduan.pdf`;
    const checklistFilename = `${spec.code}-Checklist-Audit.pdf`;
    const thumbnailPath = await generateCourseCoverWebP(coverDir, spec, i);

    await generateMultiPagePdf(path.join(uploadDir, sopFilename), spec, `SOP & Panduan: ${spec.title}`, 1);
    await generateMultiPagePdf(path.join(uploadDir, checklistFilename), spec, `Checklist: ${spec.title}`, 2);

    built.push({
      ...spec,
      thumbnailPath,
      sessions: [
        { title: `Pre-Test: ${spec.title}`, category: 'pretest', materials: [] },
        {
          title: 'Modul 1 — Konsep Dasar & Video Instruksional',
          category: 'modul',
          materials: [
            {
              title: `Materi Bacaan: ${spec.title}`,
              type: 'text',
              content: buildRichTextHtml(spec, 1),
              filePath: null,
              originalFileName: null,
            },
            { title: spec.videoTitle, type: 'video', content: spec.videoUrl, filePath: null, originalFileName: null },
            {
              title: `Dokumen SOP: ${spec.title}`,
              type: 'pdf',
              content: `Dokumen SOP resmi (${spec.code})`,
              filePath: sopFilename,
              originalFileName: `SOP-${spec.code}.pdf`,
            },
          ],
        },
        {
          title: 'Modul 2 — Standar Lapangan & Checklist Audit',
          category: 'modul',
          materials: [
            {
              title: `Panduan Implementasi: ${spec.title}`,
              type: 'text',
              content: buildRichTextHtml(spec, 2),
              filePath: null,
              originalFileName: null,
            },
            {
              title: `Checklist Verifikasi Lapangan (${spec.code})`,
              type: 'pdf',
              content: `Lembar checklist audit (${spec.code})`,
              filePath: checklistFilename,
              originalFileName: `Checklist-${spec.code}.pdf`,
            },
          ],
        },
        { title: `Post-Test: Evaluasi Akhir ${spec.code}`, category: 'posttest', materials: [] },
      ],
    });
  }

  return built;
}

module.exports = { staff, students, courseSpecs, buildCoursesWithMaterials };
