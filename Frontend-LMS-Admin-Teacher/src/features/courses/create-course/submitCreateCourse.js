import { api } from '../../../api/client';
import { createDefaultQuizState, normalizeQuizQuestionsForApi, validateMaterialDraftPayload } from './constants';

// Validates and compiles sessions, materials, and quiz totals prior to persisting the new course.
export function prepareCourseSessionsForSubmit(sessions, materialFiles) {
  const preparedSessions = [];
  for (const s of sessions) {
    const sCat = s.sessionCategory || 'modul';
    const sTitle = String(s.title || '').trim();
    const sStatus = s.status === 'draft' ? 'draft' : 'active';
    const nonEmptyMats =
      sCat === 'modul'
        ? (s.materials || []).filter(
            (m) => String(m.title || '').trim() !== '' || String(m.content || '').trim() !== '' || Boolean(materialFiles[m.key])
          )
        : [];
    const validQuizQuestions = normalizeQuizQuestionsForApi(s.quiz?.questions);

    if ((nonEmptyMats.length > 0 || validQuizQuestions.length > 0) && sTitle.length < 2) {
      return { warning: { title: 'Judul Sesi Wajib Diisi', text: 'Setiap sesi yang memiliki konten atau soal wajib memiliki judul minimal 2 karakter.' } };
    }
    for (const m of nonEmptyMats) {
      const errMsg = validateMaterialDraftPayload(m, materialFiles);
      if (errMsg) return { warning: { title: 'Konten Materi Belum Lengkap', text: errMsg } };
    }
    if (validQuizQuestions.length > 0) {
      const kindLabel = sCat === 'pretest' ? 'Pretest' : sCat === 'posttest' ? 'Post Test' : 'Quiz Modul';
      const maxViol = Number(s.quiz?.maxTabViolations ?? 3);
      if (!Number.isInteger(maxViol) || maxViol < 0 || maxViol > 20) {
        return {
          warning: {
            title: `Batas Peringatan ${kindLabel} Tidak Valid`,
            text: `Batas maksimal peringatan pelanggaran pada ${kindLabel} "${sTitle}" harus bilangan bulat antara 0 sampai 20.`
          }
        };
      }
      const totalPts = Math.round(validQuizQuestions.reduce((acc, q) => acc + Number(q.points || 0), 0) * 100) / 100;
      if (Math.abs(totalPts - 100) > 0.01) {
        return {
          warning: {
            title: `Total Skor ${kindLabel} Harus Tepat 100`,
            text: `Total bobot skor soal pada ${kindLabel} "${sTitle}" saat ini ${totalPts}. Seluruh soal wajib berjumlah tepat 100 poin (misal 2 soal = 50 + 50) sebelum disimpan.`
          }
        };
      }
    }
    if (sTitle.length >= 2 && (nonEmptyMats.length > 0 || validQuizQuestions.length > 0 || sCat !== 'modul')) {
      preparedSessions.push({
        title: sTitle,
        sessionCategory: sCat,
        status: sStatus,
        materials: nonEmptyMats,
        hasQuiz: Boolean(s.hasQuiz || sCat === 'pretest' || sCat === 'posttest'),
        quiz: s.quiz || createDefaultQuizState(sTitle),
        validQuizQuestions
      });
    }
  }
  return { preparedSessions };
}

// Executes the multi-step creation sequence: draft shell -> cover thumbnail -> sessions/materials/quizzes -> workflow action.
export async function executeCreateCourseSequence({
  courseCode,
  title,
  category,
  targetDivision,
  trainerNpk,
  description,
  enrollmentScope,
  targetStudentNpks,
  coverFile,
  preparedSessions,
  materialFiles,
  effectivePublishMode,
  reviewerEmail,
  reviewComment
}) {
  const created = await api('/courses', {
    method: 'POST',
    body: JSON.stringify({
      courseCode,
      title,
      category,
      targetDivision: category === 'Wajib' ? (String(targetDivision || '').trim() || null) : null,
      trainerNpk,
      description,
      enrollmentScope,
      targetStudentNpks,
      publishMode: 'draft',
      quiz: null
    })
  });
  const courseId = created?.course?.course_id;
  const savedCourseCode = created?.course?.course_code || courseCode;
  const publicId = created?.course?.public_id || courseId;

  if (coverFile && courseId) {
    const fd = new FormData();
    fd.append('thumbnail', coverFile);
    await api(`/courses/${courseId}/thumbnail`, { method: 'POST', body: fd });
  }

  let postTestSaved = false;
  for (let sIdx = 0; sIdx < preparedSessions.length; sIdx += 1) {
    const sess = preparedSessions[sIdx];
    const sessRes = await api(`/courses/${courseId}/sessions`, {
      method: 'POST',
      body: JSON.stringify({
        title: sess.title,
        sessionCategory: sess.sessionCategory,
        status: sess.status,
        sortOrder: sIdx + 1
      })
    });
    const sessionId = sessRes?.session?.session_id;
    if (!sessionId) continue;

    if (sess.sessionCategory === 'modul') {
      for (let mIdx = 0; mIdx < sess.materials.length; mIdx += 1) {
        const mat = sess.materials[mIdx];
        const fd = new FormData();
        fd.append('title', String(mat.title || '').trim());
        fd.append('type', mat.type || 'text');
        fd.append('content', String(mat.content || '').trim());
        fd.append('minReadMinutes', String(Math.max(0, Number(mat.minReadMinutes ?? 1))));
        fd.append('sortOrder', String(mIdx + 1));
        if (materialFiles[mat.key]) fd.append('file', materialFiles[mat.key]);
        await api(`/courses/sessions/${sessionId}/materials`, { method: 'POST', body: fd });
      }
      if (sess.hasQuiz && sess.validQuizQuestions.length > 0) {
        await postSessionQuiz(savedCourseCode, sess, sessionId, sess.quiz?.title || `Quiz ${sess.title}`);
      }
    } else if (sess.sessionCategory === 'pretest' && sess.validQuizQuestions.length > 0) {
      await postSessionQuiz(savedCourseCode, sess, sessionId, sess.quiz?.title || sess.title || 'Pretest');
    } else if (sess.sessionCategory === 'posttest' && sess.validQuizQuestions.length > 0 && !postTestSaved) {
      await postSessionQuiz(savedCourseCode, sess, 0, sess.quiz?.title || sess.title || 'Post Test Evaluasi Akhir');
      postTestSaved = true;
    }
  }

  let reviewSendResult = null;
  if (effectivePublishMode === 'submit_review' && courseId) {
    reviewSendResult = await api(`/courses/${courseId}/send-to-reviewer`, {
      method: 'POST',
      body: JSON.stringify({ reviewerEmail, adminComment: reviewComment || '' })
    });
  } else if (effectivePublishMode === 'publish_now' && courseId) {
    await api(`/courses/${courseId}/publish`, { method: 'POST', body: '{}' });
  }

  return { publicId, reviewSendResult };
}

async function postSessionQuiz(savedCourseCode, sess, sessionId, fallbackTitle) {
  const qs = sessionId > 0 ? `?sessionId=${sessionId}` : '';
  await api(`/quizzes/${encodeURIComponent(savedCourseCode)}${qs}`, {
    method: 'POST',
    body: JSON.stringify({
      title: String(fallbackTitle).trim(),
      description: String(sess.quiz?.description || '').trim(),
      passingScore: Number(sess.quiz?.passingScore ?? 75),
      maxTabViolations: Number(sess.quiz?.maxTabViolations ?? 3),
      status: sess.quiz?.status || 'published',
      sessionId,
      questions: sess.validQuizQuestions
    })
  });
}

