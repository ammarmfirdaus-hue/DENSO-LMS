import { api } from '../../../api/client';
import showAlert from '../../../utils/alert';
import { compressImageToWebP } from '../../../utils/compress-forum-image';

function resolveSessionStatusMessage({ nextStatus, title, reviewReset }) {
  const statusWord = nextStatus === 'draft' ? 'Draft' : 'Aktif';
  if (reviewReset) {
    return `Sesi "${title}" kini berstatus ${statusWord}. Karena ada perubahan oleh Teacher, status course dikembalikan ke Draft dan wajib dikirim ulang ke Reviewer.`;
  }
  return nextStatus === 'draft'
    ? `Sesi "${title}" berstatus Draft dan tidak akan muncul di Reviewer maupun Student.`
    : `Sesi "${title}" kini berstatus Aktif dan akan tampil saat diajukan ke Reviewer.`;
}

// Encapsulates course session, material, enrollment target, and cover image mutations.
export function useCourseContentActions({
  id,
  enrollmentScope,
  targetStudentNpks,
  hasPretestSession,
  hasPosttestSession,
  newSessionCategory,
  newSessionStatus,
  setBusy,
  setError,
  setNotice,
  setSelectedDetailMaterial,
  setUploadingCover,
  setNewSessionCategory,
  setNewSessionStatus,
  setShowAddSessionModal,
  load,
}) {
  async function deleteFinalMaterial(mat) {
    const confirmed = await showAlert.confirm({
      title: 'Hapus Konten Materi?',
      text: `Apakah Anda yakin ingin menghapus konten "${mat.title}"?`,
      confirmText: 'Ya, Hapus Konten',
      cancelText: 'Batal',
      danger: true,
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/courses/materials/${mat.material_id}`, { method: 'DELETE' });
      setNotice('Konten materi berhasil dihapus.');
      void showAlert.success('Konten Dihapus', `"${mat.title}" telah dihapus dari sesi.`);
      setSelectedDetailMaterial(null);
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menghapus Konten', e.message);
    } finally {
      setBusy(false);
    }
  }

  // Toggles session active/draft status; teacher edits on reviewed courses reset course status back to draft.
  async function toggleSessionStatus(session) {
    const nextStatus = session.status === 'draft' ? 'active' : 'draft';
    setBusy(true);
    setError('');
    try {
      const res = await api(`/courses/sessions/${session.session_id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      void showAlert.success(
        nextStatus === 'draft' ? 'Sesi Diubah ke Draft' : 'Sesi Diaktifkan',
        resolveSessionStatusMessage({ nextStatus, title: session.title, reviewReset: res?.reviewReset })
      );
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Mengubah Status Sesi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function reorderSessionMaterials(sessionId, orderedIds) {
    setBusy(true);
    try {
      await api(`/courses/sessions/${sessionId}/materials/reorder`, {
        method: 'PUT',
        body: JSON.stringify({ materialIds: orderedIds }),
      });
      await load();
    } catch (e) {
      void showAlert.error('Gagal Mengubah Urutan', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function moveMaterial(session, matIndex, delta) {
    const mats = [...(session.materials || [])];
    const targetIdx = matIndex + delta;
    if (targetIdx < 0 || targetIdx >= mats.length) return;
    const [moved] = mats.splice(matIndex, 1);
    mats.splice(targetIdx, 0, moved);
    await reorderSessionMaterials(
      session.session_id,
      mats.map((m) => m.material_id)
    );
  }

  async function saveEnrollmentTarget() {
    if (enrollmentScope === 'specific' && targetStudentNpks.length === 0) {
      void showAlert.warning('Pilih Student', 'Pilih minimal satu student untuk target Specific.');
      return;
    }
    setBusy(true);
    try {
      const res = await api(`/courses/${id}/enrollment-scope`, {
        method: 'PUT',
        body: JSON.stringify({ enrollmentScope, targetStudentNpks }),
      });
      void showAlert.success(
        'Target Enrollment Disimpan',
        res.enrolled > 0
          ? `Pengaturan disimpan dan ${res.enrolled} student langsung terdaftar.`
          : 'Pengaturan target enrollment berhasil diperbarui.'
      );
      await load();
    } catch (e) {
      void showAlert.error('Gagal Menyimpan Target Enrollment', e.message);
    } finally {
      setBusy(false);
    }
  }

  // Uploads course cover after client-side WebP compression (max 5 MB).
  async function uploadCover(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
      void showAlert.error('Format Tidak Didukung', 'Pilih file gambar JPG, PNG, GIF, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      void showAlert.error('Ukuran Terlalu Besar', 'Ukuran foto sampul maksimal 5 MB.');
      return;
    }
    setUploadingCover(true);
    setError('');
    setNotice('');
    try {
      const optimized = await compressImageToWebP(file);
      const formData = new FormData();
      formData.append('thumbnail', optimized);
      await api(`/courses/${id}/thumbnail`, { method: 'POST', body: formData });
      setNotice('Foto sampul course berhasil diperbarui dan disinkronkan ke portal student.');
      void showAlert.success('Foto Sampul Diperbarui', 'Sampul course kini tampil di katalog admin maupun student.');
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Mengunggah Sampul', e.message);
    } finally {
      setUploadingCover(false);
    }
  }

  async function removeCover() {
    const confirmed = await showAlert.confirm({
      title: 'Hapus Foto Sampul Course?',
      text: 'Course akan kembali menggunakan tampilan sampul ikon bawaan di portal Admin dan Student.',
      confirmText: 'Ya, Hapus Sampul',
      cancelText: 'Batal',
      danger: true,
    });
    if (!confirmed) return;

    setUploadingCover(true);
    setError('');
    setNotice('');
    try {
      await api(`/courses/${id}/thumbnail`, { method: 'DELETE' });
      setNotice('Foto sampul course berhasil dihapus.');
      void showAlert.success('Foto Sampul Dihapus', 'Course kembali menggunakan tampilan bawaan.');
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menghapus Sampul', e.message);
    } finally {
      setUploadingCover(false);
    }
  }

  async function addSession(event) {
    event.preventDefault();
    if (newSessionCategory === 'pretest' && hasPretestSession) {
      void showAlert.warning('Batas Sesi Pretest', 'Sesi Pretest hanya boleh dibuat maksimal 1 kali per course.');
      return;
    }
    if (newSessionCategory === 'posttest' && hasPosttestSession) {
      void showAlert.warning('Batas Sesi Posttest', 'Sesi Posttest hanya boleh dibuat maksimal 1 kali per course.');
      return;
    }
    const form = event.currentTarget;
    const rawTitle = new FormData(form).get('title');
    const title = (typeof rawTitle === 'string' ? rawTitle : '').trim();
    setBusy(true);
    setError('');
    try {
      const res = await api(`/courses/${id}/sessions`, {
        method: 'POST',
        body: JSON.stringify({ title, sessionCategory: newSessionCategory, status: newSessionStatus }),
      });
      const statusNote =
        newSessionStatus === 'draft' ? 'Draft — disembunyikan dari Reviewer' : 'Aktif — tampil di Reviewer';
      const createdMsg = res?.reviewReset
        ? `Sesi "${title}" ditambahkan. Karena course diubah oleh Teacher, status course dikembalikan ke Draft dan wajib diajukan ulang ke Reviewer sebelum publikasi.`
        : `Sesi "${title}" (${statusNote}) berhasil ditambahkan.`;
      void showAlert.success('Sesi Pembelajaran Dibuat', createdMsg);
      form.reset();
      setNewSessionCategory('modul');
      setNewSessionStatus('active');
      setShowAddSessionModal(false);
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menambah Sesi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateSession(event, editingSession, setEditingSession) {
    event.preventDefault();
    if (!editingSession?.session_id) return;
    const cleanTitle = String(editingSession.title || '').trim();
    if (cleanTitle.length < 2) {
      void showAlert.warning('Judul Terlalu Pendek', 'Judul sesi minimal 2 karakter.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await api(`/courses/sessions/${editingSession.session_id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: cleanTitle,
          sessionCategory: editingSession.sessionCategory,
          status: editingSession.status,
        }),
      });
      const msg = res?.reviewReset
        ? `Sesi "${cleanTitle}" diperbarui. Karena course diubah oleh Teacher, status course dikembalikan ke Draft dan wajib diajukan ulang ke Reviewer.`
        : `Sesi "${cleanTitle}" berhasil diperbarui.`;
      void showAlert.success('Sesi Diperbarui', msg);
      setEditingSession(null);
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Memperbarui Sesi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteSession(session) {
    const confirmed = await showAlert.confirm({
      title: 'Hapus Sesi Pembelajaran?',
      text: `Sesi "${session.title}" beserta seluruh materi dan soal evaluasi di dalamnya akan dihapus permanen.`,
      confirmText: 'Ya, Hapus Sesi',
      cancelText: 'Batal',
      danger: true,
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/courses/sessions/${session.session_id}`, { method: 'DELETE' });
      setNotice(`Sesi "${session.title}" berhasil dihapus.`);
      void showAlert.success('Sesi Dihapus', `Sesi "${session.title}" telah dihapus dari course.`);
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menghapus Sesi', e.message);
    } finally {
      setBusy(false);
    }
  }

  return {
    deleteFinalMaterial,
    toggleSessionStatus,
    updateSession,
    deleteSession,
    reorderSessionMaterials,
    moveMaterial,
    saveEnrollmentTarget,
    uploadCover,
    removeCover,
    addSession,
  };
}
