import { useMemo, useState } from 'react';
import showAlert from '../../../utils/alert';
import {
  createEmptyMaterial,
  createEmptySession,
  normalizeQuizQuestionsForApi,
  validateMaterialDraftPayload,
} from '../constants/createCourseConstants';

function resolveSessionQuizLabel(cat) {
  if (cat === 'pretest') return 'Pretest';
  if (cat === 'posttest') return 'Post Test';
  return 'Quiz Modul';
}

function collectInvalidScoreQuizzes(activeSessions) {
  const invalidScoreQuizzes = [];
  for (const s of activeSessions) {
    const qs = normalizeQuizQuestionsForApi(s.quiz?.questions);
    if (!qs.length) continue;
    const sumPts = Math.round(qs.reduce((acc, q) => acc + Number(q.points || 0), 0) * 100) / 100;
    if (Math.abs(sumPts - 100) > 0.01) {
      const kindLabel = resolveSessionQuizLabel(s.sessionCategory || 'modul');
      invalidScoreQuizzes.push(`${kindLabel} "${s.title || 'Tanpa Judul'}" (saat ini ${sumPts}/100)`);
    }
  }
  return invalidScoreQuizzes;
}

// Manages draft sessions, materials staging, completeness checks, and modal state for CreateCoursePage.
export function useCreateCourseState({ draft, setDraft, trainerNpk, canAssignTrainer }) {
  const [materialFiles, setMaterialFiles] = useState({});
  const [addSessionOpen, setAddSessionOpen] = useState(false);
  const [editingSessionKey, setEditingSessionKey] = useState(null);
  const [newSessionCategory, setNewSessionCategory] = useState('modul');
  const [newSessionTitle, setNewSessionTitle] = useState('');
  const [newSessionStatus, setNewSessionStatus] = useState('active');
  const [quizModalSessionKey, setQuizModalSessionKey] = useState(null);
  const [materialModalState, setMaterialModalState] = useState(null);

  const sessions = useMemo(() => draft.sessions || [], [draft.sessions]);
  const hasOtherPretestSession = sessions.some(
    (s) => s.key !== editingSessionKey && String(s.sessionCategory || '').toLowerCase() === 'pretest'
  );
  const hasOtherPosttestSession = sessions.some(
    (s) => s.key !== editingSessionKey && String(s.sessionCategory || '').toLowerCase() === 'posttest'
  );

  function updateSession(sessionKey, patch) {
    setDraft({ sessions: sessions.map((s) => (s.key === sessionKey ? { ...s, ...patch } : s)) });
  }

  function removeSessionRow(sessionKey) {
    setDraft({ sessions: sessions.filter((s) => s.key !== sessionKey) });
  }

  function moveMaterialRow(sessionKey, matIndex, delta) {
    setDraft({
      sessions: sessions.map((s) => {
        if (s.key !== sessionKey) return s;
        const list = [...(s.materials || [])];
        const nextIndex = matIndex + delta;
        if (nextIndex < 0 || nextIndex >= list.length) return s;
        const [moved] = list.splice(matIndex, 1);
        list.splice(nextIndex, 0, moved);
        return { ...s, materials: list };
      }),
    });
  }

  function removeMaterialRow(sessionKey, matKey) {
    setMaterialFiles((prev) => {
      const next = { ...prev };
      delete next[matKey];
      return next;
    });
    setDraft({
      sessions: sessions.map((s) =>
        s.key === sessionKey ? { ...s, materials: (s.materials || []).filter((m) => m.key !== matKey) } : s
      ),
    });
  }

  function openAddSessionModal(defaultCat = 'modul') {
    const alreadyPretest = sessions.some((s) => String(s.sessionCategory || '').toLowerCase() === 'pretest');
    const alreadyPosttest = sessions.some((s) => String(s.sessionCategory || '').toLowerCase() === 'posttest');
    const safeCat =
      (defaultCat === 'pretest' && alreadyPretest) || (defaultCat === 'posttest' && alreadyPosttest)
        ? 'modul'
        : defaultCat;
    setEditingSessionKey(null);
    setNewSessionCategory(safeCat);
    setNewSessionTitle('');
    setNewSessionStatus('active');
    setAddSessionOpen(true);
  }

  function openEditSessionModal(sess) {
    setEditingSessionKey(sess.key);
    setNewSessionCategory(sess.sessionCategory || 'modul');
    setNewSessionTitle(sess.title || '');
    setNewSessionStatus(sess.status === 'draft' ? 'draft' : 'active');
    setAddSessionOpen(true);
  }

  function handleConfirmAddSession(e) {
    e.preventDefault();
    e.stopPropagation();
    if (newSessionCategory === 'pretest' && hasOtherPretestSession) {
      void showAlert.warning('Batas Sesi Pretest', 'Sesi Pretest hanya boleh dibuat maksimal 1 kali per kursus.');
      return;
    }
    if (newSessionCategory === 'posttest' && hasOtherPosttestSession) {
      void showAlert.warning('Batas Sesi Posttest', 'Sesi Posttest hanya boleh dibuat maksimal 1 kali per kursus.');
      return;
    }
    const cleanTitle = newSessionTitle.trim();
    if (cleanTitle.length < 2) {
      void showAlert.warning('Judul Sesi Wajib Diisi', 'Masukkan judul sesi minimal 2 karakter.');
      return;
    }
    if (editingSessionKey) {
      updateSession(editingSessionKey, {
        title: cleanTitle,
        sessionCategory: newSessionCategory,
        status: newSessionStatus,
        hasQuiz:
          newSessionCategory === 'pretest' || newSessionCategory === 'posttest'
            ? true
            : Boolean(sessions.find((s) => s.key === editingSessionKey)?.hasQuiz),
      });
    } else {
      setDraft({
        sessions: [
          ...sessions,
          createEmptySession(sessions.length + 1, newSessionCategory, cleanTitle, newSessionStatus),
        ],
      });
    }
    setAddSessionOpen(false);
    setEditingSessionKey(null);
  }

  function openMaterialModal(sessionKey, existingMat = null) {
    if (existingMat) {
      setMaterialModalState({
        sessionKey,
        matKey: existingMat.key,
        form: {
          title: existingMat.title || '',
          type: existingMat.type || 'text',
          minReadMinutes: existingMat.minReadMinutes ?? 1,
          content: existingMat.content || '',
        },
        file: materialFiles[existingMat.key] || null,
      });
      return;
    }
    const fresh = createEmptyMaterial(1);
    setMaterialModalState({
      sessionKey,
      matKey: null,
      tempKey: fresh.key,
      form: { title: '', type: 'text', minReadMinutes: 1, content: '' },
      file: null,
    });
  }

  function handleSaveMaterialModal(e) {
    e.preventDefault();
    e.stopPropagation();
    if (!materialModalState) return;
    const { sessionKey, matKey, tempKey, form: mForm, file } = materialModalState;
    const keyToUse = matKey || tempKey;
    const errMsg = validateMaterialDraftPayload({ ...mForm, key: keyToUse }, { [keyToUse]: file });
    if (errMsg) {
      const titleMap = {
        'Judul materi minimal 2 karakter.': 'Judul Materi Wajib Diisi',
        'isi teks minimal 5 karakter': 'Isi Teks Belum Lengkap',
        'URL HTTPS yang valid': 'URL Tidak Valid',
        'link YouTube HTTPS': 'Konten Video Belum Lengkap',
      };
      const alertTitle = Object.entries(titleMap).find(([k]) => errMsg.includes(k))?.[1] || 'File Wajib Diunggah';
      void showAlert.warning(alertTitle, errMsg);
      return;
    }

    const savedMat = {
      key: keyToUse,
      title: String(mForm.title || '').trim(),
      type: mForm.type,
      minReadMinutes: Math.max(0, Number(mForm.minReadMinutes ?? 1)),
      content: String(mForm.content || '').trim(),
    };
    setMaterialFiles((prev) => {
      const next = { ...prev };
      if (file) next[keyToUse] = file;
      else delete next[keyToUse];
      return next;
    });
    setDraft({
      sessions: sessions.map((s) => {
        if (s.key !== sessionKey) return s;
        const list = s.materials || [];
        return { ...s, materials: matKey ? list.map((m) => (m.key === matKey ? savedMat : m)) : [...list, savedMat] };
      }),
    });
    setMaterialModalState(null);
  }

  const contentCompleteness = useMemo(() => {
    const hasTeacher = !canAssignTrainer || String(trainerNpk || '').trim().length > 0;
    const activeSessions = sessions.filter((s) => (s.status || 'active') === 'active');
    const hasPretest = activeSessions.some(
      (s) => (s.sessionCategory || 'modul') === 'pretest' && normalizeQuizQuestionsForApi(s.quiz?.questions).length > 0
    );
    const hasModuleMaterial = activeSessions.some(
      (s) =>
        (s.sessionCategory || 'modul') === 'modul' &&
        (s.materials || []).some((m) => String(m.title || '').trim().length >= 2)
    );
    const hasPostTest = activeSessions.some(
      (s) => (s.sessionCategory || 'modul') === 'posttest' && normalizeQuizQuestionsForApi(s.quiz?.questions).length > 0
    );

    const invalidScoreQuizzes = collectInvalidScoreQuizzes(activeSessions);
    const missing = [];
    if (!hasTeacher) missing.push('Teacher Penanggung Jawab (wajib dipilih sebelum kirim ke Reviewer / Publish)');
    if (!hasPretest) missing.push('Pretest (minimal 1 sesi Pretest berstatus Aktif beserta minimal 1 soal)');
    if (!hasModuleMaterial)
      missing.push('Modul / Materi (minimal 1 sesi Modul berstatus Aktif beserta minimal 1 konten materi)');
    if (!hasPostTest) missing.push('Post Test (minimal 1 sesi Posttest berstatus Aktif beserta minimal 1 soal)');
    if (invalidScoreQuizzes.length > 0)
      missing.push(`Total skor soal wajib tepat 100 pada: ${invalidScoreQuizzes.join(', ')}`);

    return {
      hasTeacher,
      hasPretest,
      hasModuleMaterial,
      hasPostTest,
      scoresExact100: hasPretest && hasPostTest && invalidScoreQuizzes.length === 0,
      isComplete: missing.length === 0,
      missing,
    };
  }, [sessions, trainerNpk, canAssignTrainer]);

  const activeQuizModalSession = sessions.find((s) => s.key === quizModalSessionKey) || null;
  const filledMaterialCount = sessions.reduce(
    (acc, s) => acc + (s.materials || []).filter((m) => String(m.title || '').trim().length >= 2).length,
    0
  );

  return {
    sessions,
    materialFiles,
    setMaterialFiles,
    addSessionOpen,
    setAddSessionOpen,
    editingSessionKey,
    setEditingSessionKey,
    newSessionCategory,
    setNewSessionCategory,
    newSessionTitle,
    setNewSessionTitle,
    newSessionStatus,
    setNewSessionStatus,
    hasOtherPretestSession,
    hasOtherPosttestSession,
    quizModalSessionKey,
    setQuizModalSessionKey,
    activeQuizModalSession,
    materialModalState,
    setMaterialModalState,
    contentCompleteness,
    filledMaterialCount,
    updateSession,
    removeSessionRow,
    moveMaterialRow,
    removeMaterialRow,
    openAddSessionModal,
    openEditSessionModal,
    handleConfirmAddSession,
    openMaterialModal,
    handleSaveMaterialModal,
  };
}
