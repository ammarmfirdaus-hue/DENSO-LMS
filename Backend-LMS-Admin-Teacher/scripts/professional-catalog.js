const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const PDFDocument = require('pdfkit');
const sharp = require('sharp');

const staff = [
  {
    npk: '100001',
    name: 'Hendra Wijaya',
    email: 'hendra.wijaya@denso-lms.co.id',
    role: 'admin',
    department: 'IT & Digitalisasi',
    position: 'Administrator',
    phone: '08118001001'
  },
  {
    npk: '200001',
    name: 'Rini Kusumawardani',
    email: 'rini.kusuma@denso-lms.co.id',
    role: 'reviewer',
    department: 'HRD & GA',
    position: 'HRD Staff',
    phone: '08118002001'
  },
  {
    npk: '300001',
    name: 'Raka Pratama',
    email: 'raka.pratama@denso-lms.co.id',
    role: 'teacher',
    department: 'HSE & Safety',
    position: 'Safety Officer',
    phone: '08118003001'
  }
];

const students = [
  { npk: '400001', name: 'Dina Rahmawati', email: 'dina.rahmawati@denso-lms.co.id', department: 'Produksi', position: 'Operator', phone: '0812-8400-0001' },
  { npk: '400002', name: 'Bima Prasetyo', email: 'bima.prasetyo@denso-lms.co.id', department: 'Quality Assurance', position: 'QC Inspector', phone: '0812-8400-0002' },
  { npk: '400003', name: 'Sari Wulandari', email: 'sari.wulandari@denso-lms.co.id', department: 'Engineering', position: 'Process Engineer', phone: '0812-8400-0003' },
  { npk: '400004', name: 'Rizky Ramadhan', email: 'rizky.ramadhan@denso-lms.co.id', department: 'Produksi', position: 'Operator', phone: '0812-8400-0004' },
  { npk: '400005', name: 'Nadia Putri', email: 'nadia.putri@denso-lms.co.id', department: 'PPIC & Warehouse', position: 'Warehouse Staff', phone: '0812-8400-0005' },
  { npk: '400006', name: 'Ilham Saputra', email: 'ilham.saputra@denso-lms.co.id', department: 'Engineering', position: 'Process Engineer', phone: '0812-8400-0006' },
  { npk: '400007', name: 'Putri Maharani', email: 'putri.maharani@denso-lms.co.id', department: 'Quality Assurance', position: 'QA Staff', phone: '0812-8400-0007' },
  { npk: '400008', name: 'Arif Hidayat', email: 'arif.hidayat@denso-lms.co.id', department: 'Produksi', position: 'Line Leader', phone: '0812-8400-0008' },
  { npk: '400009', name: 'Lina Marlina', email: 'lina.marlina@denso-lms.co.id', department: 'PPIC & Warehouse', position: 'Warehouse Staff', phone: '0812-8400-0009' },
  { npk: '400010', name: 'Yoga Mahendra', email: 'yoga.mahendra@denso-lms.co.id', department: 'Maintenance', position: 'Mechanical Technician', phone: '0812-8400-0010' }
];

// 10 Professional Industrial & Manufacturing Courses with real YouTube references and PDF SOPs
const courseSpecs = [
  {
    code: 'DX-K3-001',
    title: 'Keselamatan Kerja Manufaktur & LOTO (OSHA 1910.147)',
    category: 'Wajib',
    scope: 'all',
    trainerNpk: '300001',
    videoUrl: 'https://www.youtube.com/watch?v=n1gWyBOn4OM',
    videoTitle: 'Prosedur Langkah Demi Langkah Lockout / Tagout (LOTO)',
    summary: 'Standar wajib K3 manufaktur mencakup penggunaan APD, identifikasi sumber energi berbahaya, dan 6 langkah baku Lockout/Tagout (LOTO) sesuai OSHA 1910.147.',
    objectives: ['Mengidentifikasi 5 jenis energi berbahaya (listrik, pneumatik, hidrolik, termal, gravitasi).', 'Melaksanakan 6 langkah isolasi energi LOTO dan verifikasi Zero Energy State.', 'Menerapkan inspeksi APD wajib sebelum memasuki lini produksi.'],
    checklist: ['Matikan mesin melalui panel kontrol normal', 'Isolasi breaker listrik & valve tekanan utama', 'Pasang gembok LOTO pribadi & tag identitas', 'Uji tombol start untuk memastikan Zero Energy State']
  },
  {
    code: 'DX-QA-002',
    title: 'Pengendalian Kualitas & Implementasi 5S Area Kerja',
    category: 'Wajib',
    scope: 'all',
    trainerNpk: '300001',
    videoUrl: 'https://www.youtube.com/watch?v=ctkjvss98nM',
    videoTitle: 'Masterclass 5S Lean di Lantai Produksi',
    summary: 'Pembekalan pengendalian mutu berbasis Built-in Quality dan penerapan 5 pilar 5S (Seiri, Seiton, Seiso, Seiketsu, Shitsuke) untuk menjaga lingkungan kerja bebas defect.',
    objectives: ['Memahami prinsip Jangan Terima, Jangan Buat, Jangan Kirim Defect.', 'Melakukan Red Tagging (Seiri) dan Shadow Board (Seiton) di stasiun kerja.', 'Melaksanakan audit 5S harian lintas shift secara konsisten.'],
    checklist: ['Pisahkan barang perlu dan tidak perlu (Red Tag)', 'Kembalikan alat ke shadow board berlabel', 'Bersihkan mesin sambil inspeksi kebocoran', 'Catat skor audit harian di papan kontrol visual']
  },
  {
    code: 'DX-LEAN-003',
    title: 'Lean Manufacturing & Siklus Kaizen PDCA',
    category: 'Pilihan',
    scope: 'all',
    trainerNpk: '300001',
    videoUrl: 'https://www.youtube.com/watch?v=lr7xACh6xvA',
    videoTitle: 'Kaizen, PDCA & Eliminasi Pemborosan (Muda)',
    summary: 'Metodologi Lean Manufacturing untuk mengidentifikasi 7+1 pemborosan (Muda), pemetaan Value Stream (VSM), serta eksekusi perbaikan berkelanjutan dengan siklus PDCA.',
    objectives: ['Mengenali 7+1 jenis pemborosan di lantai produksi dan logistik.', 'Menyusun analisis akar masalah menggunakan 5-Why dan Fishbone.', 'Menjalankan proyek Kaizen PDCA dan standardisasi hasil perbaikan.'],
    checklist: ['Observasi langsung di Gemba selama 30 menit', 'Kelompokkan aktivitas Value-Added vs Non-Value-Added', 'Susun hipotesis perbaikan pada tahap Plan', 'Validasi hasil sebelum standardisasi (Act)']
  },
  {
    code: 'DX-PLC-004',
    title: 'Otomasi Industri & Safety Light Curtain (ISO 13849)',
    category: 'Pilihan',
    scope: 'specific',
    targetStudents: ['400003', '400006', '400010'],
    trainerNpk: '300001',
    videoUrl: 'https://www.youtube.com/watch?v=jjiUkTd58Jo',
    videoTitle: 'Cara Kerja Safety Light Curtain, Sinyal OSSD & Safety PLC',
    summary: 'Pelatihan teknis bagi tim Engineering dan Maintenance mengenai arsitektur Safety PLC, sensor optik/induktif, sinyal dual-channel OSSD, dan verifikasi safety light curtain.',
    objectives: ['Memahami prinsip kerja pemancar/penerima Light Curtain dan sinyal OSSD.', 'Menghitung jarak aman pemasangan tirai cahaya berdasarkan waktu henti mesin.', 'Melakukan pengujian fungsi interlock sebelum serah terima produksi.'],
    checklist: ['Verifikasi dual-channel OSSD pada modul Safety Relay', 'Uji test rod pada zona atas, tengah, dan bawah', 'Pastikan lampu indikator hijau/merah merespons instan', 'Dokumentasikan hasil uji di log maintenance']
  },
  {
    code: 'DX-MNT-005',
    title: 'Autonomous Maintenance & Total Productive Maintenance (TPM)',
    category: 'Wajib',
    scope: 'all',
    trainerNpk: '300001',
    videoUrl: 'https://www.youtube.com/watch?v=mUf0sJNZxOQ',
    videoTitle: '7 Langkah Autonomous Maintenance (Jishu Hozen) TPM',
    summary: 'Penerapan 8 pilar TPM dengan fokus pada Autonomous Maintenance (Jishu Hozen) agar operator mampu mendeteksi keabnormalan mesin sejak dini dan mencegah unplanned breakdown.',
    objectives: ['Memahami konsep Cleaning with Meaning sebagai langkah awal inspeksi.', 'Memasang Fuguai Tag (kartu temuan keabnormalan) pada titik kritis mesin.', 'Menyusun standar CIL (Cleaning, Inspection, Lubrication) harian.'],
    checklist: ['Periksa level oli hidrolik dan pelumas', 'Deteksi suara, getaran, atau suhu abnormal', 'Pasang kartu merah/putih pada temuan Fuguai', 'Kencangkan baut pengaman yang kendor']
  },
  {
    code: 'DX-FMEA-006',
    title: 'Process FMEA (AIAG-VDA) & Mitigasi Risiko Manufaktur',
    category: 'Pilihan',
    scope: 'specific',
    targetStudents: ['400002', '400003', '400007'],
    trainerNpk: '300001',
    videoUrl: 'https://www.youtube.com/watch?v=1NGhJSuhA4w',
    videoTitle: 'Panduan Step-by-Step Process FMEA (PFMEA)',
    summary: 'Analisis mode kegagalan proses (PFMEA) berbasis standar harmonisasi AIAG-VDA untuk memprioritaskan tindakan pencegahan (Prevention) sebelum cacat mencapai pelanggan.',
    objectives: ['Menyusun struktur proses, fungsi, dan failure mode secara sistematis.', 'Menilai Severity, Occurrence, Detection serta Action Priority (AP).', 'Menetapkan Control Plan dan Poka-Yoke dari item prioritas tinggi.'],
    checklist: ['Petakan seluruh langkah proses di PFMEA worksheet', 'Tentukan Severity berdasarkan dampak ke customer/plant', 'Prioritaskan Prevention Control dibanding Detection', 'Tinjau ulang AP setelah implementasi perbaikan']
  },
  {
    code: 'DX-POKA-007',
    title: 'Poka-Yoke (Error Proofing) di Lini Perakitan',
    category: 'Wajib',
    scope: 'all',
    trainerNpk: '300001',
    videoUrl: 'https://www.youtube.com/watch?v=hGIRCAVXmKE',
    videoTitle: 'Konsep & Contoh Nyata Poka-Yoke Error Proofing',
    summary: 'Teknik pencegahan kesalahan manusia (human error) di lini perakitan melalui desain jig asimetris, sensor kehadiran part, dan mekanisme shutdown otomatis.',
    objectives: ['Membedakan metode Control, Warning, dan Contact Poka-Yoke.', 'Mengidentifikasi titik rawan kesalahan pemasangan atau salah komponen.', 'Memverifikasi efektivitas Poka-Yoke menggunakan master sample NG setiap awal shift.'],
    checklist: ['Lakukan uji Master NG (Red Rabbit) sebelum produksi', 'Pastikan sensor menghentikan siklus jika part terbalik', 'Catat hasil verifikasi Poka-Yoke di checksheet', 'Laporkan segera jika sensor gagal mendeteksi NG']
  },
  {
    code: 'DX-SPC-008',
    title: 'Statistical Process Control (SPC) & Kapabilitas Proses (Cp/Cpk)',
    category: 'Pilihan',
    scope: 'specific',
    targetStudents: ['400002', '400003', '400007'],
    trainerNpk: '300001',
    videoUrl: 'https://www.youtube.com/watch?v=mp_weUOJsQc',
    videoTitle: 'Memahami Control Chart X-bar R & Kapabilitas Cp/Cpk',
    summary: 'Pengendalian proses statistik menggunakan peta kendali X-bar R dan P-chart untuk membedakan variasi alami (common cause) dan variasi khusus (special cause).',
    objectives: ['Membaca peta kendali X-bar R dan mendeteksi sinyal out-of-control.', 'Menghitung indeks kapabilitas proses Cp dan Cpk (target >= 1.33).', 'Mengambil tindakan korektif berbasis data statistik sebelum terjadi scrap.'],
    checklist: ['Ambil sampel subgrup sesuai frekuensi Control Plan', 'Plot nilai rata-rata dan range pada peta kendali', 'Periksa aturan Nelson/Western Electric bila ada tren', 'Hitung ulang Cpk setelah penyetelan mesin']
  },
  {
    code: 'DX-6SIG-009',
    title: 'Lean Six Sigma Yellow Belt: Metodologi DMAIC',
    category: 'Pilihan',
    scope: 'all',
    trainerNpk: '300001',
    videoUrl: 'https://www.youtube.com/watch?v=1I8CiseE3VQ',
    videoTitle: 'Pengenalan Lengkap Metodologi Six Sigma DMAIC',
    summary: 'Pelatihan terstruktur pemecahan masalah kompleks berbasis data melalui 5 fase DMAIC (Define, Measure, Analyze, Improve, Control) untuk menurunkan variasi proses.',
    objectives: ['Menyusun Project Charter dan SIPOC pada fase Define.', 'Melakukan validasi sistem pengukuran (MSA / Gage R&R) pada fase Measure.', 'Mengunci hasil perbaikan pada fase Control menggunakan SOP dan SPC.'],
    checklist: ['Definisikan metrik CTQ (Critical to Quality)', 'Kumpulkan data baseline yang valid', 'Verifikasi akar masalah dengan uji hipotesis', 'Implementasikan rencana kontrol jangka panjang']
  },
  {
    code: 'DX-ISO9-010',
    title: 'Sistem Manajemen Mutu ISO 9001:2015 & IATF 16949',
    category: 'Wajib',
    scope: 'all',
    trainerNpk: '300001',
    videoUrl: 'https://www.youtube.com/watch?v=aey2c0VsZNc',
    videoTitle: 'Klausul Inti ISO 9001 & Pendekatan Proses Otomotif',
    summary: 'Pemahaman standar manajemen mutu ISO 9001:2015 dan persyaratan spesifik industri otomotif IATF 16949 terkait pengendalian dokumen, traceability, dan audit internal.',
    objectives: ['Memahami 7 prinsip manajemen mutu dan siklus PDCA berbasis risiko.', 'Menjaga ketertelusuran (traceability) lot produksi dan status inspeksi.', 'Menyiapkan bukti objektif yang rapi saat audit internal maupun eksternal.'],
    checklist: ['Gunakan hanya dokumen kerja berstatus Terkendali (Controlled)', 'Pastikan label status OK/NG/Hold terpasang jelas', 'Catat nomor lot material pada kartu proses', 'Tindak lanjuti temuan CAR sebelum tenggat waktu']
  }
];

function buildRichTextHtml(course, moduleIndex) {
  if (moduleIndex === 1) {
    return `
      <h3>Ringkasan Materi: ${course.title}</h3>
      <p>${course.summary}</p>
      <h4>Tujuan Pembelajaran</h4>
      <ul>
        ${course.objectives.map((obj) => `<li>${obj}</li>`).join('')}
      </ul>
      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>
    `.trim();
  }
  return `
    <h3>Standar Implementasi &amp; Checklist Lapangan</h3>
    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>${course.title}</strong>:</p>
    <table>
      <thead>
        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>
      </thead>
      <tbody>
        ${course.checklist.map((item, idx) => `<tr><td>${idx + 1}</td><td>${item}</td><td>Wajib Dipenuhi</td></tr>`).join('')}
      </tbody>
    </table>
    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>
  `.trim();
}

function generateMultiPagePdf(filePath, course, docTitle, moduleIndex) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: docTitle, Author: 'DENSO LMS Training Center' } });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    // Page 1: Cover / Standard Operating Procedure Overview
    doc.rect(0, 0, doc.page.width, 95).fill('#c8102e');
    doc.fillColor('#ffffff').fontSize(10).font('Helvetica-Bold').text('PT DENSO MANUFACTURING INDONESIA · LEARNING MANAGEMENT SYSTEM', 50, 28);
    doc.fontSize(18).text(docTitle, 50, 48, { width: doc.page.width - 100 });

    doc.fillColor('#1e293b').fontSize(11).font('Helvetica-Bold').text(`Kode Course: ${course.code}`, 50, 120);
    doc.font('Helvetica').fontSize(10).fillColor('#475569').text(`Kategori: ${course.category}  |  Modul ${moduleIndex}  |  Dokumen Terkendali`, 50, 138);

    doc.moveTo(50, 160).lineTo(doc.page.width - 50, 160).strokeColor('#cbd5e1').stroke();

    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(13).text('1. Latar Belakang & Ruang Lingkup', 50, 178);
    doc.font('Helvetica').fontSize(10.5).fillColor('#334155').text(course.summary, 50, 200, { align: 'justify', lineGap: 4 });

    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(13).text('2. Tujuan Kompetensi Peserta', 50, 275);
    let y = 298;
    course.objectives.forEach((obj, idx) => {
      doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#c8102e').text(`${idx + 1}.`, 50, y);
      doc.font('Helvetica').fillColor('#334155').text(obj, 70, y, { width: doc.page.width - 120, lineGap: 3 });
      y += 28;
    });

    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(13).text('3. Referensi Standar & Kepatuhan', 50, y + 12);
    doc.font('Helvetica').fontSize(10).fillColor('#475569').text(
      'Dokumen ini disusun sebagai acuan pelatihan internal karyawan. Setiap penyimpangan di area kerja wajib dilaporkan kepada Line Leader, Trainer, atau Tim HSE/QA terkait.',
      50,
      y + 34,
      { width: doc.page.width - 100, lineGap: 4 }
    );

    doc.fontSize(9).fillColor('#94a3b8').text('Halaman 1 dari 2 · DENSO LMS Official Training Document', 50, doc.page.height - 45, { align: 'center' });

    // Page 2: Operational Checklist & Verification Matrix
    doc.addPage();
    doc.rect(0, 0, doc.page.width, 60).fill('#0f172a');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(13).text(`${course.code} — Checklist Verifikasi & Standar Lapangan`, 50, 22);

    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(13).text('4. Langkah Kerja & Checklist Wajib', 50, 85);
    let cy = 115;
    course.checklist.forEach((step, idx) => {
      doc.roundedRect(50, cy, doc.page.width - 100, 48, 6).fillAndStroke('#f8fafc', '#cbd5e1');
      doc.fillColor('#c8102e').font('Helvetica-Bold').fontSize(11).text(`Langkah ${idx + 1}`, 64, cy + 10);
      doc.fillColor('#1e293b').font('Helvetica').fontSize(10.5).text(step, 64, cy + 26, { width: doc.page.width - 140 });
      cy += 60;
    });

    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(12).text('5. Catatan Evaluasi Trainer & Reviewer', 50, cy + 15);
    doc.roundedRect(50, cy + 38, doc.page.width - 100, 85, 6).strokeColor('#cbd5e1').stroke();
    doc.font('Helvetica').fontSize(9.5).fillColor('#64748b').text(
      'Peserta dinyatakan lulus modul ini apabila telah menyelesaikan seluruh materi bacaan, menonton video instruksional, meninjau seluruh halaman dokumen ini, serta mencapai nilai minimal 75 pada evaluasi Post-Test.',
      64,
      cy + 52,
      { width: doc.page.width - 128, lineGap: 4 }
    );

    doc.fontSize(9).fillColor('#94a3b8').text('Halaman 2 dari 2 · DENSO LMS Official Training Document', 50, doc.page.height - 45, { align: 'center' });

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapTitle(title, maxChars = 28) {
  const words = String(title || '').split(/\s+/);
  const lines = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxChars && current) {
      lines.push(current);
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

const COVER_PALETTES = [
  ['#991b1b', '#dc2626', '#f87171'], // Safety Red
  ['#0f172a', '#1d4ed8', '#60a5fa'], // Quality Navy/Blue
  ['#064e3b', '#059669', '#34d399'], // Lean/Env Emerald
  ['#1e1b4b', '#4338ca', '#818cf8'], // Automation Indigo
  ['#451a03', '#d97706', '#fbbf24'], // Maintenance Amber
  ['#134e4a', '#0d9488', '#2dd4bf']  // Engineering Teal
];

async function generateCourseCoverWebP(coverDir, course, index) {
  const [c1, c2, accent] = COVER_PALETTES[index % COVER_PALETTES.length];
  const lines = wrapTitle(course.title, 26);
  const titleSvg = lines
    .map((line, i) => `<text x="72" y="${310 + i * 64}" font-family="DejaVu Sans, Arial, sans-serif" font-size="48" font-weight="700" fill="#ffffff">${escapeXml(line)}</text>`)
    .join('');

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c1}" />
          <stop offset="100%" stop-color="${c2}" />
        </linearGradient>
        <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
          <path d="M 48 0 L 0 0 0 48" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
        </pattern>
      </defs>
      <rect width="1280" height="720" fill="url(#bg)" />
      <rect width="1280" height="720" fill="url(#grid)" />
      <circle cx="1140" cy="140" r="240" fill="${accent}" fill-opacity="0.14" />
      <circle cx="1040" cy="590" r="190" fill="#ffffff" fill-opacity="0.06" />
      <rect x="72" y="72" width="170" height="42" rx="8" fill="#ffffff" fill-opacity="0.16" />
      <text x="157" y="100" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="700" fill="#ffffff">${escapeXml(course.category.toUpperCase())}</text>
      <rect x="258" y="72" width="180" height="42" rx="8" fill="${accent}" fill-opacity="0.28" />
      <text x="348" y="100" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="700" fill="#ffffff">${escapeXml(course.code)}</text>
      <text x="72" y="235" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="600" fill="${accent}" letter-spacing="2">DENSO MANUFACTURING · TRAINING MODULE</text>
      ${titleSvg}
      <rect x="72" y="575" width="1136" height="2" fill="#ffffff" fill-opacity="0.2" />
      <text x="72" y="625" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" fill="#e2e8f0">Pre-Test · Materi Teks · Video Instruksional · Dokumen SOP PDF · Post-Test</text>
    </svg>
  `;

  const stableUuid = crypto.createHash('md5').update(`denso-cover-${course.code}`).digest('hex');
  const uuid = `${stableUuid.slice(0, 8)}-${stableUuid.slice(8, 12)}-4${stableUuid.slice(13, 16)}-8${stableUuid.slice(17, 20)}-${stableUuid.slice(20, 32)}`;
  const filename = `${uuid}.webp`;
  await sharp(Buffer.from(svg)).webp({ quality: 88 }).toFile(path.join(coverDir, filename));
  return `/courses/thumbnails/${filename}`;
}

async function buildCoursesWithMaterials(uploadDir, coverDir = null) {
  await fs.promises.mkdir(uploadDir, { recursive: true });
  if (coverDir) await fs.promises.mkdir(coverDir, { recursive: true });
  const builtCourses = [];

  for (let idx = 0; idx < courseSpecs.length; idx += 1) {
    const spec = courseSpecs[idx];
    const sopFilename = `${spec.code}-SOP-Panduan.pdf`;
    const checklistFilename = `${spec.code}-Checklist-Audit.pdf`;
    const thumbnailPath = coverDir ? await generateCourseCoverWebP(coverDir, spec, idx) : null;

    await generateMultiPagePdf(
      path.join(uploadDir, sopFilename),
      spec,
      `SOP & Panduan Pelatihan: ${spec.title}`,
      1
    );
    await generateMultiPagePdf(
      path.join(uploadDir, checklistFilename),
      spec,
      `Lembar Kerja & Checklist: ${spec.title}`,
      2
    );

    builtCourses.push({
      ...spec,
      thumbnailPath,
      sessions: [
        {
          title: `Pre-Test: ${spec.title}`,
          category: 'pretest',
          materials: []
        },
        {
          title: `Modul 1 — Konsep Dasar & Video Instruksional`,
          category: 'modul',
          materials: [
            {
              title: `Materi Bacaan: ${spec.title}`,
              type: 'text',
              content: buildRichTextHtml(spec, 1),
              filePath: null,
              originalFileName: null
            },
            {
              title: spec.videoTitle,
              type: 'video',
              content: spec.videoUrl,
              filePath: null,
              originalFileName: null
            },
            {
              title: `Dokumen SOP: ${spec.title}`,
              type: 'pdf',
              content: `Dokumen SOP resmi (${spec.code}) — 2 halaman lengkap.`,
              filePath: sopFilename,
              originalFileName: `SOP-${spec.code}.pdf`
            }
          ]
        },
        {
          title: `Modul 2 — Standar Lapangan & Checklist Audit`,
          category: 'modul',
          materials: [
            {
              title: `Panduan Implementasi: ${spec.title}`,
              type: 'text',
              content: buildRichTextHtml(spec, 2),
              filePath: null,
              originalFileName: null
            },
            {
              title: `Checklist Verifikasi Lapangan (${spec.code})`,
              type: 'pdf',
              content: `Lembar checklist audit & verifikasi lapangan (${spec.code}) — 2 halaman lengkap.`,
              filePath: checklistFilename,
              originalFileName: `Checklist-${spec.code}.pdf`
            }
          ]
        },
        {
          title: `Post-Test: Evaluasi Akhir ${spec.code}`,
          category: 'posttest',
          materials: []
        }
      ]
    });
  }

  return builtCourses;
}

module.exports = {
  staff,
  students,
  courseSpecs,
  buildCoursesWithMaterials
};

