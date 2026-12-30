import { useState } from 'react';
import { api } from '../../../api/client';
import showAlert from '../../../utils/alert';
import { compressImageToWebP } from '../../../utils/compress-forum-image';

const REVIEWER_ROLE = 'reviewer';
const USERS_JOBS_ENDPOINT = '/jobs/users';

function readFormStringFields(form) {
  const result = {};
  for (const [key, val] of new FormData(form).entries()) {
    result[key] = typeof val === 'string' ? val : '';
  }
  return result;
}

// Encapsulates create, update, avatar, deactivate/reactivate, delete, transfer, and bulk user actions.
export function useUsersActions({
  currentUser,
  isAdmin,
  load,
  setUsers,
  setSelectedUsers,
  selectedEligibleUsers,
  setError,
  setNotice,
  createUserRole,
  editTarget,
  setEditTarget,
  editRole,
  editStatus,
  emailTarget,
  setEmailTarget,
  transferTarget,
  setTransferTarget,
  setShowCreateUserModal,
  setShowCreateReviewerModal,
}) {
  const [busy, setBusy] = useState(false);
  const [uploadingTargetAvatar, setUploadingTargetAvatar] = useState(false);

  async function submitAccountCreate(event, { role, endpoint, queueTitle, directTitle, fallbackError, closeModal }) {
    event.preventDefault();
    const form = event.currentTarget;
    const raw = readFormStringFields(form);
    const values = {
      ...raw,
      role,
      sendEmail: raw.sendEmail === 'on',
    };

    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (values.sendEmail) {
        await api(USERS_JOBS_ENDPOINT, {
          method: 'POST',
          body: JSON.stringify({
            items: [{ ...values, action: 'upsert', status: 'active', label: `${values.fullname} (${values.npk})` }],
          }),
        });
        void showAlert.success(
          queueTitle,
          `Akun ${role === REVIEWER_ROLE ? 'reviewer ' : ''}${values.npk} akan dibuat dan kredensial dikirim ke ${values.email}.`
        );
      } else {
        await api(endpoint, { method: 'POST', body: JSON.stringify(values) });
        void showAlert.success(
          directTitle,
          `Akun ${role === REVIEWER_ROLE ? 'reviewer' : values.fullname} (${role === REVIEWER_ROLE ? values.fullname : values.role}) berhasil ditambahkan.`
        );
      }
      closeModal();
      form.reset();
      await load();
    } catch (e) {
      setError(e.message || fallbackError);
      void showAlert.error(role === REVIEWER_ROLE ? 'Gagal Membuat Reviewer' : 'Gagal Membuat Pengguna', e.message);
    } finally {
      setBusy(false);
    }
  }

  function handleCreateUser(event) {
    return submitAccountCreate(event, {
      role: createUserRole,
      endpoint: '/users',
      queueTitle: 'Pembuatan Akun Masuk Antrean',
      directTitle: 'Pengguna Dibuat',
      fallbackError: 'Gagal menambahkan pengguna baru.',
      closeModal: () => setShowCreateUserModal(false),
    });
  }

  function handleCreateReviewer(event) {
    return submitAccountCreate(event, {
      role: REVIEWER_ROLE,
      endpoint: '/reviewers',
      queueTitle: 'Akun Reviewer Masuk Antrean',
      directTitle: 'Reviewer Dibuat',
      fallbackError: 'Gagal menambahkan reviewer baru.',
      closeModal: () => setShowCreateReviewerModal(false),
    });
  }

  async function handleImportUsers(rows) {
    if (!Array.isArray(rows) || !rows.length) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api(USERS_JOBS_ENDPOINT, {
        method: 'POST',
        body: JSON.stringify({
          items: rows.map((row) => ({
            ...row,
            action: 'upsert',
            status: 'active',
            label: `${row.fullname} (${row.npk})`,
          })),
        }),
      });
      setShowCreateUserModal(false);
      void showAlert.success(
        'Impor Masuk Antrean',
        `Antrean #${result?.jobId || '-'} memproses ${rows.length} akun secara bertahap dan real-time.`
      );
    } catch (e) {
      setError(e.message || 'Impor pengguna gagal diproses.');
      void showAlert.error('Impor Pengguna Gagal', e.message || 'Periksa data dan coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadTargetAvatar(file) {
    if (!editTarget || !file) return;
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
      void showAlert.warning('Format Tidak Didukung', 'Pilih file gambar JPG, PNG, GIF, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      void showAlert.warning('Ukuran Terlalu Besar', 'Ukuran foto profil maksimal 5 MB.');
      return;
    }
    setUploadingTargetAvatar(true);
    try {
      const webpFile = await compressImageToWebP(file);
      const fd = new FormData();
      fd.append('image', webpFile, webpFile.name);
      const res = await api(`/users/${encodeURIComponent(editTarget.employee_npk)}/avatar`, {
        method: 'POST',
        body: fd,
      });
      const nextAvatar = res.avatarPath || null;
      setEditTarget((prev) => (prev ? { ...prev, avatar_path: nextAvatar } : prev));
      setUsers((prev) =>
        prev.map((u) => (u.employee_npk === editTarget.employee_npk ? { ...u, avatar_path: nextAvatar } : u))
      );
      if (editTarget.employee_npk === currentUser?.npk) {
        window.dispatchEvent(new CustomEvent('dls_profile_updated', { detail: { avatar_path: nextAvatar } }));
      }
      void showAlert.success('Foto Profil Diperbarui', `Foto profil ${editTarget.fullname} berhasil diperbarui.`);
    } catch (e) {
      void showAlert.error('Gagal Mengunggah Foto', e.message || 'Pastikan format JPG, PNG, GIF, atau WebP.');
    } finally {
      setUploadingTargetAvatar(false);
    }
  }

  async function handleRemoveTargetAvatar() {
    if (!editTarget) return;
    setUploadingTargetAvatar(true);
    try {
      await api(`/users/${encodeURIComponent(editTarget.employee_npk)}/avatar`, { method: 'DELETE' });
      setEditTarget((prev) => (prev ? { ...prev, avatar_path: null } : prev));
      setUsers((prev) =>
        prev.map((u) => (u.employee_npk === editTarget.employee_npk ? { ...u, avatar_path: null } : u))
      );
      if (editTarget.employee_npk === currentUser?.npk) {
        window.dispatchEvent(new CustomEvent('dls_profile_updated', { detail: { avatar_path: null } }));
      }
      void showAlert.success('Foto Profil Dihapus', `Foto profil ${editTarget.fullname} telah dihapus.`);
    } catch (e) {
      void showAlert.error('Gagal Menghapus Foto', e.message);
    } finally {
      setUploadingTargetAvatar(false);
    }
  }

  async function runUserUpdateAndNotify({ values, queueUpdate, isStudentPromotion, isRenamingNpk, trimmedNewNpk }) {
    if (queueUpdate) {
      await api(USERS_JOBS_ENDPOINT, {
        method: 'POST',
        body: JSON.stringify({
          items: [
            {
              ...values,
              action: 'upsert',
              npk: editTarget.employee_npk,
              label: `${values.fullname} (${editTarget.employee_npk})`,
            },
          ],
        }),
      });
    } else {
      await api(`/users/${encodeURIComponent(editTarget.employee_npk)}`, {
        method: 'PUT',
        body: JSON.stringify(values),
      });
    }

    if (editTarget.employee_npk === currentUser?.npk && !values.sendEmail) {
      window.dispatchEvent(
        new CustomEvent('dls_profile_updated', {
          detail: {
            name: values.fullname,
            email: values.email,
            department: values.department,
            position: values.position,
            phone_number: values.phoneNumber,
          },
        })
      );
    }

    setEditTarget(null);
    await load();
    if (queueUpdate) {
      void showAlert.success(
        'Perubahan Masuk Antrean',
        `Perubahan akun ${editTarget.employee_npk} dan email kredensial akan diproses di latar belakang.`
      );
    } else if (isStudentPromotion) {
      void showAlert.success('Student Dipromosikan', `Akun ${editTarget.employee_npk} sekarang berstatus Teacher.`);
    } else if (isRenamingNpk) {
      void showAlert.success(
        'Perubahan Disimpan',
        `Data akun ${values.fullname} berhasil diperbarui (NPK berubah dari ${editTarget.employee_npk} menjadi ${trimmedNewNpk}).`
      );
    } else {
      void showAlert.success('Perubahan Disimpan', `Data akun ${values.fullname} berhasil diperbarui.`);
    }
  }

  async function handleUpdate(event) {
    event.preventDefault();
    if (!editTarget) return;
    const form = event.currentTarget;
    const raw = readFormStringFields(form);
    const values = {
      ...raw,
      role: editRole,
      status: editStatus,
      sendEmail: raw.sendEmail === 'on',
    };

    const targetReviewerNpk = form.targetReviewerNpk?.value;
    if (targetReviewerNpk) values.targetReviewerNpk = targetReviewerNpk;

    const trimmedNewNpk = typeof values.newNpk === 'string' ? values.newNpk.trim() : '';
    const isRenamingNpk = isAdmin && Boolean(trimmedNewNpk) && trimmedNewNpk !== editTarget.employee_npk;
    if (isRenamingNpk) values.newNpk = trimmedNewNpk;
    else delete values.newNpk;

    const isStudentPromotion = editTarget.role === 'student' && editRole === 'teacher';
    if (isStudentPromotion) {
      const confirmed = await showAlert.confirm({
        title: 'Promosikan Student menjadi Teacher?',
        text: `Akun ${editTarget.fullname} akan memakai role Teacher. Riwayat course tetap tersimpan dan bisa diakses melalui Mode Belajar.`,
        confirmText: 'Promosikan ke Teacher',
        cancelText: 'Batal',
        icon: 'question',
      });
      if (!confirmed) return;
    }

    if (values.sendEmail && values.password && values.password.length < 12) {
      void showAlert.error('Kata Sandi Kurang Panjang', 'Kata sandi minimal 12 karakter jika ingin dikirim via email.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const queueUpdate = values.sendEmail && !isStudentPromotion && !isRenamingNpk;
      await runUserUpdateAndNotify({ values, queueUpdate, isStudentPromotion, isRenamingNpk, trimmedNewNpk });
    } catch (e) {
      setError(e.message || 'Gagal memperbarui akun.');
      void showAlert.error('Gagal Memperbarui Akun', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function queueSingleUserAction(user, action, title, text, confirmText, successTitle, successText) {
    if (user.employee_npk === currentUser?.npk) {
      void showAlert.error(
        'Operasi Ditolak',
        `Anda tidak dapat ${action === 'deactivate' ? 'menonaktifkan' : 'menghapus'} akun sendiri.`
      );
      return;
    }
    if (user.role === REVIEWER_ROLE && Number(user.active_reviews || 0) > 0) {
      setTransferTarget({ ...user, pendingAction: action });
      return;
    }
    const confirmed = await showAlert.confirm({ title, text, confirmText, cancelText: 'Batal', icon: 'warning' });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(USERS_JOBS_ENDPOINT, {
        method: 'POST',
        body: JSON.stringify({
          items: [
            {
              action,
              npk: user.employee_npk,
              fullname: user.fullname,
              email: user.email,
              role: user.role,
              label: `${user.fullname} (${user.employee_npk})`,
            },
          ],
        }),
      });
      void showAlert.success(successTitle, successText);
      setSelectedUsers((prev) => {
        const next = new Set(prev);
        next.delete(String(user.employee_npk));
        return next;
      });
    } catch (e) {
      const fallback = action === 'deactivate' ? 'Gagal menonaktifkan akun.' : 'Gagal menghapus akun.';
      setError(e.message || fallback);
      void showAlert.error(action === 'deactivate' ? 'Gagal Menonaktifkan Akun' : 'Gagal Menghapus Akun', e.message);
    } finally {
      setBusy(false);
    }
  }

  function handleDeactivate(user) {
    return queueSingleUserAction(
      user,
      'deactivate',
      'Nonaktifkan Akun?',
      `Akun ${user.fullname} (${user.employee_npk}) tidak akan dapat masuk ke portal. Data dan riwayat tetap tersimpan.`,
      'Ya, Nonaktifkan',
      'Penonaktifan Masuk Antrean',
      `Akun ${user.fullname} sedang diproses untuk dinonaktifkan.`
    );
  }

  function handleDelete(user) {
    return queueSingleUserAction(
      user,
      'delete',
      'Hapus Akun Pengguna Permanen?',
      `Akun ${user.fullname} (${user.employee_npk}) akan dihapus permanen dari daftar pengguna, sedangkan riwayat pembelajaran, nilai, dan sertifikat tetap tersimpan.`,
      'Ya, Hapus Akun',
      'Penghapusan Masuk Antrean',
      `Penghapusan akun ${user.fullname} sedang diproses.`
    );
  }

  async function handleReactivate(user) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/users/${encodeURIComponent(user.employee_npk)}`, {
        method: 'PUT',
        body: JSON.stringify({ fullname: user.fullname, email: user.email, role: user.role, status: 'active' }),
      });
      void showAlert.success('Akun Diaktifkan', `Akses masuk untuk ${user.fullname} berhasil dipulihkan.`);
      await load();
    } catch (e) {
      setError(e.message || 'Gagal mengaktifkan akun.');
      void showAlert.error('Gagal Mengaktifkan Akun', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleTransferReviewTasks(event) {
    event.preventDefault();
    if (!transferTarget) return;
    const targetReviewerNpk = event.currentTarget.targetReviewerNpk?.value;
    if (!targetReviewerNpk) {
      void showAlert.error('Pilih Reviewer Pengganti', 'Silakan pilih reviewer pengganti aktif.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/reviewers/${encodeURIComponent(transferTarget.employee_npk)}/transfer-review-tasks`, {
        method: 'POST',
        body: JSON.stringify({ targetReviewerNpk }),
      });
      if (transferTarget.pendingAction === 'deactivate' || transferTarget.pendingAction === 'delete') {
        const isDelete = transferTarget.pendingAction === 'delete';
        await api(USERS_JOBS_ENDPOINT, {
          method: 'POST',
          body: JSON.stringify({
            items: [
              {
                action: transferTarget.pendingAction,
                npk: transferTarget.employee_npk,
                fullname: transferTarget.fullname,
                email: transferTarget.email,
                role: transferTarget.role,
                label: `${transferTarget.fullname} (${transferTarget.employee_npk})`,
              },
            ],
          }),
        });
        void showAlert.success(
          isDelete ? 'Tugas Dialihkan & Akun Dihapus' : 'Tugas Dialihkan & Akun Dinonaktifkan',
          `Seluruh tugas aktif dialihkan dan akun ${transferTarget.fullname} ${isDelete ? 'dihapus' : 'dinonaktifkan'}.`
        );
      } else {
        void showAlert.success(
          'Tugas Review Berhasil Dialihkan',
          `Seluruh antrean review aktif dari ${transferTarget.fullname} dialihkan ke reviewer pengganti.`
        );
      }
      setTransferTarget(null);
      await load();
    } catch (e) {
      setError(e.message || 'Gagal mengalihkan tugas review.');
      void showAlert.error('Gagal Mengalihkan Tugas', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSendEmail(event) {
    event.preventDefault();
    if (!emailTarget) return;
    const rawPassword = new FormData(event.currentTarget).get('password');
    const password = typeof rawPassword === 'string' ? rawPassword : '';
    if (password.length < 12) {
      void showAlert.error('Kata Sandi Kurang Panjang', 'Kata sandi baru minimal 12 karakter.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(USERS_JOBS_ENDPOINT, {
        method: 'POST',
        body: JSON.stringify({
          items: [
            {
              action: 'upsert',
              npk: emailTarget.employee_npk,
              fullname: emailTarget.fullname,
              email: emailTarget.email,
              role: emailTarget.role,
              status: emailTarget.status,
              password,
              sendEmail: true,
              label: `${emailTarget.fullname} (${emailTarget.employee_npk})`,
            },
          ],
        }),
      });
      void showAlert.success(
        'Pengiriman Email Masuk Antrean',
        `Kredensial akun untuk ${emailTarget.fullname} akan dikirim ke ${emailTarget.email}.`
      );
      setEmailTarget(null);
      await load();
    } catch (e) {
      setError(e.message || 'Gagal mengirim email kredensial.');
      void showAlert.error('Gagal Mengirim Email', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkDelete() {
    if (!selectedEligibleUsers.length) return;
    const confirmed = await showAlert.confirm({
      title: `Hapus ${selectedEligibleUsers.length} Akun Terpilih Permanen?`,
      text: 'Akun terpilih akan dihapus permanen dari portal melalui antrean latar belakang. Riwayat nilai, progres belajar, forum, dan sertifikat tetap tersimpan.',
      confirmText: `Hapus ${selectedEligibleUsers.length} Akun`,
      cancelText: 'Batal',
      danger: true,
    });
    if (!confirmed) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(USERS_JOBS_ENDPOINT, {
        method: 'POST',
        body: JSON.stringify({
          items: selectedEligibleUsers.map((u) => ({
            action: 'delete',
            npk: u.employee_npk,
            fullname: u.fullname,
            email: u.email,
            role: u.role,
            label: `${u.fullname} (${u.employee_npk})`,
          })),
        }),
      });
      void showAlert.success(
        'Antrean Hapus Dibuat',
        `${selectedEligibleUsers.length} akun dijadwalkan untuk dihapus secara berurutan.`
      );
      setSelectedUsers(new Set());
    } catch (e) {
      setError(e.message || 'Gagal memproses antrean hapus.');
      void showAlert.error('Gagal Memproses Antrean', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkDeactivate() {
    const activeTargets = selectedEligibleUsers.filter((u) => u.status === 'active');
    if (!activeTargets.length) return;
    const confirmed = await showAlert.confirm({
      title: `Nonaktifkan ${activeTargets.length} Akun Terpilih?`,
      text: 'Akses masuk akun terpilih akan dinonaktifkan tanpa menghapus akun dari daftar.',
      confirmText: `Nonaktifkan ${activeTargets.length} Akun`,
      cancelText: 'Batal',
      icon: 'warning',
    });
    if (!confirmed) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(USERS_JOBS_ENDPOINT, {
        method: 'POST',
        body: JSON.stringify({
          items: activeTargets.map((u) => ({
            action: 'deactivate',
            npk: u.employee_npk,
            fullname: u.fullname,
            email: u.email,
            role: u.role,
            label: `${u.fullname} (${u.employee_npk})`,
          })),
        }),
      });
      void showAlert.success(
        'Penonaktifan Masuk Antrean',
        `${activeTargets.length} akun dijadwalkan untuk dinonaktifkan.`
      );
      setSelectedUsers(new Set());
    } catch (e) {
      setError(e.message || 'Gagal memproses antrean penonaktifan.');
      void showAlert.error('Gagal Memproses Antrean', e.message);
    } finally {
      setBusy(false);
    }
  }

  return {
    busy,
    uploadingTargetAvatar,
    handleCreateUser,
    handleImportUsers,
    handleCreateReviewer,
    handleUploadTargetAvatar,
    handleRemoveTargetAvatar,
    handleUpdate,
    handleDeactivate,
    handleReactivate,
    handleDelete,
    handleTransferReviewTasks,
    handleSendEmail,
    handleBulkDelete,
    handleBulkDeactivate,
  };
}
