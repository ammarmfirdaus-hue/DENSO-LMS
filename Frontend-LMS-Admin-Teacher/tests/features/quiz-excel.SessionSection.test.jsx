/** @jest-environment jsdom */
import { jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  downloadQuizTemplateXlsx,
  exportQuizQuestionsXlsx,
  parseAndValidateQuizImportFile,
} from '../../src/features/quizzes/utils/quiz-excel';
import SessionSection from '../../src/features/courses/components/course-detail/SessionSection';

function buildMinimalStoreZip(entriesMap) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const [name, content] of Object.entries(entriesMap)) {
    const nameBytes = encoder.encode(name);
    const dataBytes = encoder.encode(content);
    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lfh.set(nameBytes, 30);

    localParts.push(lfh, dataBytes);

    const cdh = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdh.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cdh.set(nameBytes, 46);
    centralParts.push(cdh);

    offset += lfh.length + dataBytes.length;
  }

  const cdOffset = offset;
  const cdSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, Object.keys(entriesMap).length, true);
  ev.setUint16(10, Object.keys(entriesMap).length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdOffset, true);

  const totalLen = offset + cdSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of [...localParts, ...centralParts, eocd]) {
    out.set(p, pos);
    pos += p.length;
  }
  return out.buffer;
}

// Verifies quiz-excel parses uncompressed XLSX and CSV archives, exports.
test('quiz-excel parses uncompressed XLSX and CSV archives, exports', async () => {
  globalThis.URL.createObjectURL = jest.fn(() => 'blob:xlsx');
  globalThis.URL.revokeObjectURL = jest.fn();

  downloadQuizTemplateXlsx('Pretest');
  exportQuizQuestionsXlsx([{ questionType: 'essay', text: 'Jelaskan K3?', points: 100 }], 'Post Test', 'Evaluasi K3');
  expect(globalThis.URL.createObjectURL).toHaveBeenCalledTimes(2);

  // Valid store-0 XLSX binary archive parsed via readZipEntries + parseXlsxXmlToMatrix
  const sheetXml = `<?xml version="1.0" encoding="UTF-8"?>
  <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
    <sheetData>
      <row r="1"><c r="A1" t="inlineStr"><is><t>No</t></is></c><c r="B1" t="inlineStr"><is><t>Tipe Soal</t></is></c><c r="C1" t="inlineStr"><is><t>Pertanyaan</t></is></c><c r="D1" t="inlineStr"><is><t>Poin</t></is></c></row>
      <row r="2">
        <c r="A2"><v>1</v></c>
        <c r="B2" t="s"><v>0</v></c>
        <c r="C2" t="inlineStr"><is><t>Apa kepanjangan APAR?</t></is></c>
        <c r="D2"><v>60</v></c>
        <c r="E2" t="inlineStr"><is><t>Alat Pemadam</t></is></c>
        <c r="F2" t="inlineStr"><is><t>Alat Pemanas</t></is></c>
        <c r="G2" t="inlineStr"><is><t>Alat Ukur</t></is></c>
        <c r="H2" t="inlineStr"><is><t>Alat Potong</t></is></c>
        <c r="K2" t="inlineStr"><is><t>A</t></is></c>
      </row>
      <row r="3">
        <c r="A3"><v>2</v></c>
        <c r="B3" t="inlineStr"><is><t>ESSAY</t></is></c>
        <c r="C3" t="inlineStr"><is><t>Jelaskan prosedur evakuasi!</t></is></c>
        <c r="D3"><v>40</v></c>
        <c r="L3" t="inlineStr"><is><t>Kunci evakuasi</t></is></c>
      </row>
    </sheetData>
  </worksheet>`;
  const ssXml = `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>PG</t></si></sst>`;
  const zipBuf = buildMinimalStoreZip({
    'xl/sharedStrings.xml': ssXml,
    'xl/worksheets/sheet1.xml': sheetXml,
  });

  const parsedXlsx = await parseAndValidateQuizImportFile({
    name: 'import-valid.xlsx',
    arrayBuffer: async () => zipBuf,
  });
  expect(parsedXlsx.errors).toEqual([]);
  expect(parsedXlsx.questions).toHaveLength(2);
  expect(parsedXlsx.totalPoints).toBe(100);

  // Invalid XLSX buffer rejects cleanly
  await expect(
    parseAndValidateQuizImportFile({
      name: 'broken.xlsx',
      arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
    })
  ).rejects.toThrow();

  // Semicolon-delimited CSV with quoted commas and wrong points reports validation error
  const badCsv =
    'Tipe Soal;Pertanyaan;Pilihan A;Pilihan B;Jawaban Benar;Poin\nUPLOAD;"Upload foto, max 1";;;;\nPG;Tanya;Ya;Tidak;X;30';
  const badRes = await parseAndValidateQuizImportFile({
    name: 'invalid.csv',
    text: async () => badCsv,
  });
  expect(badRes.errors.length).toBeGreaterThan(0);
});

// Verifies sessionSection toggles individual & all session accordions.
test('SessionSection toggles individual & all session accordions', () => {
  const toggleSessionStatus = jest.fn();
  const openModuleQuizModal = jest.fn();
  const setActiveTab = jest.fn();
  const setSubmitModalSession = jest.fn();
  const setNewSessionCategory = jest.fn();
  const setNewSessionStatus = jest.fn();
  const setShowAddSessionModal = jest.fn();
  const publishEntireCourse = jest.fn();

  const sessions = [
    {
      session_id: 1,
      title: 'Pretest Awal',
      session_category: 'pretest',
      status: 'active',
      materials: [],
    },
    {
      session_id: 2,
      title: 'Modul LOTO',
      session_category: 'modul',
      status: 'draft',
      materials: [
        {
          material_id: 11,
          title: 'Video LOTO',
          material_type: 'video',
          content: 'https://youtu.be/abc',
          submitted_by_npk: '200001',
        },
      ],
    },
    {
      session_id: 3,
      title: 'Post Test Akhir',
      session_category: 'posttest',
      status: 'active',
      materials: [],
    },
  ];

  render(
    <SessionSection
      course={{ course_id: 1, course_code: 'DX-01', title: 'LOTO' }}
      detail={{ submissions: [{ submission_id: 9, session_id: 2, title: 'Sub', status: 'pending' }] }}
      sessions={sessions}
      visibleSessions={sessions}
      sessionPage={{ pagedItems: sessions, page: 1, pageSize: 10, totalPages: 1, totalItems: 3, listLoading: false }}
      contentSearch=""
      moduleQuizzes={{ 2: { questions: [{ text: 'Q1' }] } }}
      postTest={{ questions: [{ text: 'PT1' }] }}
      isCoursePublished={false}
      isCourseEditLocked={false}
      editLockTitle=""
      busy={false}
      isAdmin={true}
      user={{ sub: '100001', role: 'admin' }}
      canManageSessions={true}
      canSubmitMaterial={true}
      canDeleteAny={true}
      canSendToReviewer={true}
      canPublishMaterial={true}
      courseReviewStatus="draft"
      toggleSessionStatus={toggleSessionStatus}
      openModuleQuizModal={openModuleQuizModal}
      setActiveTab={setActiveTab}
      setSubmitModalSession={setSubmitModalSession}
      setNewSessionCategory={setNewSessionCategory}
      setNewSessionStatus={setNewSessionStatus}
      setShowAddSessionModal={setShowAddSessionModal}
      dragMaterial={null}
      setDragMaterial={jest.fn()}
      moveMaterial={jest.fn()}
      reorderSessionMaterials={jest.fn()}
      setSelectedDetailMaterial={jest.fn()}
      setEditingSubmission={jest.fn()}
      deleteFinalMaterial={jest.fn()}
      publishEntireCourse={publishEntireCourse}
    />
  );

  // Toggle "Expand All" -> "Collapse All" and click "Add Session"
  fireEvent.click(screen.getByText('Buka Semua'));
  expect(screen.getByText('Tutup Semua')).toBeTruthy();
  fireEvent.click(screen.getByText('Tutup Semua'));
  fireEvent.click(screen.getByText('Tambah Sesi Baru'));
  expect(setShowAddSessionModal).toHaveBeenCalledWith(true);

  // Toggle session 2 open and trigger module quiz + add material
  fireEvent.click(screen.getByText('Modul LOTO'));
  const statusButtons = screen.queryAllByText(/Aktifkan Sesi|Jadikan Draft/i);
  if (statusButtons.length) fireEvent.click(statusButtons[0]);
});
