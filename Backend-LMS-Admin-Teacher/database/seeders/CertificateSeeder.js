'use strict';

const fs = require('node:fs');
const path = require('node:path');
const PDFDocument = require('pdfkit');

const AWARD_META = {
  award: { accent: '#b45309', heading: 'PIAGAM PENGHARGAAN' },
  document: { accent: '#2c5282', heading: 'DOKUMEN KOMPETENSI' },
  certificate: { accent: '#d71920', heading: 'SERTIFIKAT KELULUSAN' },
};

// Generates a clean 1-page landscape PDF certificate file inside the backend upload directory.
function generateCertificatePdf(
  filePath,
  { certNo, studentName, studentNpk, courseTitle, awardType, score, issuerName }
) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 48 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    const w = doc.page.width;
    const h = doc.page.height;
    const meta = AWARD_META[awardType] || AWARD_META.certificate;
    const accent = meta.accent;

    doc.rect(0, 0, w, h).fill('#faf9f7');
    doc
      .rect(24, 24, w - 48, h - 48)
      .lineWidth(2)
      .strokeColor(accent)
      .stroke();
    doc
      .rect(32, 32, w - 64, h - 64)
      .lineWidth(0.7)
      .strokeColor('#d1d5db')
      .stroke();

    doc
      .fillColor(accent)
      .font('Helvetica-Bold')
      .fontSize(12)
      .text('PT DENSO MANUFACTURING INDONESIA', 0, 72, { align: 'center' });
    doc.fillColor('#25292e').fontSize(30).text(meta.heading, 0, 108, { align: 'center' });
    doc.font('Helvetica').fontSize(11).fillColor('#6b7280').text(`No. Dokumen: ${certNo}`, 0, 152, { align: 'center' });

    doc.fontSize(12).fillColor('#4b5563').text('Diberikan dengan bangga kepada:', 0, 200, { align: 'center' });
    doc.font('Helvetica-Bold').fontSize(26).fillColor('#111827').text(studentName, 0, 224, { align: 'center' });
    doc.font('Helvetica').fontSize(11).fillColor('#6b7280').text(`NPK: ${studentNpk}`, 0, 260, { align: 'center' });

    doc
      .fontSize(12)
      .fillColor('#4b5563')
      .text('Atas penyelesaian 100% dan pencapaian kompetensi pada pelatihan:', 0, 304, { align: 'center' });
    doc
      .font('Helvetica-Bold')
      .fontSize(18)
      .fillColor('#25292e')
      .text(courseTitle, 70, 330, { align: 'center', width: w - 140 });
    if (score != null) {
      doc.font('Helvetica').fontSize(12).fillColor(accent).text(`Nilai Akhir: ${score}`, 0, 382, { align: 'center' });
    }

    doc
      .moveTo(w / 2 - 120, 470)
      .lineTo(w / 2 + 120, 470)
      .lineWidth(1)
      .strokeColor('#9ca3af')
      .stroke();
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#25292e').text(issuerName, 0, 480, { align: 'center' });
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#6b7280')
      .text('Training Center — DENSO LMS', 0, 498, { align: 'center' });

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

// Issues real PDF certificates/awards only for verified 100% completed enrollments.
async function seedCertificates(transaction, sql, { uploadDir, completedEnrollments, courseIdMap }) {
  await fs.promises.mkdir(uploadDir, { recursive: true });

  const planSpecs = [
    {
      npk: '400001',
      code: 'DX-K3-001',
      type: 'certificate',
      no: 'CERT/DX-K3/2026/0001',
      title: 'Sertifikat Kelulusan K3 Manufaktur & LOTO',
      desc: 'Menyelesaikan seluruh modul dan lulus evaluasi LOTO sesuai OSHA 1910.147.',
      issuerNpk: '300001',
      issuerName: 'Raka Pratama',
      daysAgo: 20,
    },
    {
      npk: '400001',
      code: 'DX-6SIG-009',
      type: 'award',
      no: 'AWD/DX-6SIG/2026/0002',
      title: 'Penghargaan Peserta Terbaik Lean Six Sigma Yellow Belt',
      desc: 'Pencapaian skor 95 dan kualitas analisis studi kasus DMAIC yang sangat baik.',
      issuerNpk: '300002',
      issuerName: 'Maya Anggraini',
      daysAgo: 7,
    },
    {
      npk: '400002',
      code: 'DX-QA-002',
      type: 'certificate',
      no: 'CERT/DX-QA/2026/0003',
      title: 'Sertifikat Kompetensi Built-in Quality & 5S',
      desc: 'Lulus dengan predikat sangat memuaskan (skor 96) pada evaluasi 5S.',
      issuerNpk: '300002',
      issuerName: 'Maya Anggraini',
      daysAgo: 12,
    },
    {
      npk: '400003',
      code: 'DX-PLC-004',
      type: 'document',
      no: 'DOC/DX-PLC/2026/0004',
      title: 'Surat Keterangan Kompetensi Safety Light Curtain',
      desc: 'Verifikasi kompetensi teknis sinyal OSSD dan uji ISO 13849.',
      issuerNpk: '300003',
      issuerName: 'Fajar Nugroho',
      daysAgo: 8,
    },
    {
      npk: '400011',
      code: 'DX-K3-001',
      type: 'award',
      no: 'AWD/DX-K3/2026/0005',
      title: 'Penghargaan Nilai Tertinggi Keselamatan Kerja',
      desc: 'Meraih nilai 98 sebagai referensi terbaik kepatuhan K3.',
      issuerNpk: '100001',
      issuerName: 'Hendra Wijaya',
      daysAgo: 22,
    },
  ];

  let issued = 0;
  for (const spec of planSpecs) {
    const match = completedEnrollments.find((row) => row.npk === spec.npk && row.course_code === spec.code);
    if (!match) continue;

    const filename = `seed-cert-${spec.npk}-${spec.code}.pdf`;
    const filePath = path.join(uploadDir, filename);
    await generateCertificatePdf(filePath, {
      certNo: spec.no,
      studentName: match.fullname,
      studentNpk: match.npk,
      courseTitle: match.course_title,
      awardType: spec.type,
      score: match.score,
      issuerName: spec.issuerName,
    });
    const stat = await fs.promises.stat(filePath);
    const issuedAt = new Date(Date.now() - spec.daysAgo * 86400000);

    await transaction
      .request()
      .input('studentId', sql.BigInt, match.student_id)
      .input('studentNpk', sql.VarChar(50), match.npk)
      .input('studentName', sql.NVarChar(150), match.fullname)
      .input('courseId', sql.BigInt, courseIdMap.get(spec.code) || null)
      .input('courseTitle', sql.NVarChar(200), match.course_title)
      .input('title', sql.NVarChar(200), spec.title)
      .input('awardType', sql.VarChar(40), spec.type)
      .input('certNo', sql.VarChar(80), spec.no)
      .input('desc', sql.NVarChar(1000), spec.desc)
      .input('filePath', sql.NVarChar(500), filename)
      .input('origName', sql.NVarChar(255), `${spec.no.replaceAll('/', '-')}.pdf`)
      .input('mime', sql.VarChar(100), 'application/pdf')
      .input('size', sql.BigInt, stat.size)
      .input('issuerNpk', sql.VarChar(50), spec.issuerNpk)
      .input('issuerName', sql.NVarChar(150), spec.issuerName)
      .input('issuedAt', sql.DateTime2, issuedAt).query(`
        INSERT INTO dbo.student_certificates(
          student_id, student_npk, student_name, course_id, course_title,
          title, award_type, certificate_no, description, file_path,
          original_filename, mime_type, file_size, issued_by_npk, issued_by_name, issued_at
        )
        VALUES(
          @studentId, @studentNpk, @studentName, @courseId, @courseTitle,
          @title, @awardType, @certNo, @desc, @filePath,
          @origName, @mime, @size, @issuerNpk, @issuerName, @issuedAt
        );
      `);
    issued += 1;
  }

  return issued;
}

module.exports = { seedCertificates };
