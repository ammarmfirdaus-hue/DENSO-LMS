import { api, fetchApi } from '../../../api/client';
import showAlert from '../../../utils/alert';

// Encapsulates course review, email verification, publish/unpublish, delete, and legacy submission workflow actions.
export function useCourseWorkflowActions({
  id,
  navigate,
  isAdmin,
  course,
  activeLearnersCount,
  contentCompleteness,
  selectedReviewerEmail,
  adminReviewComment,
  rejectingSubmission,
  rejectComment,
  setBusy,
  setError,
  setNotice,
  setAdminReviewComment,
  setVerifyingEmail,
  setEmailCheckReport,
  setRejectingSubmission,
  setRejectComment,
  setShowAddSessionModal,
  load,
}) {
  async function submitCourseForReview() {
    if (!contentCompleteness.isComplete) {
      void showAlert.warning(
        'Konten Course Belum Lengkap',
        `Wajib melengkapi seluruh komponen berikut sebelum mengirim ke Reviewer:\n• ${contentCompleteness.missing.join('\n• ')}`
      );
      return;
    }
    setBusy(true);
    try {
      await api(`/courses/${id}/submit-review`, { method: 'POST', body: '{}' });
      void showAlert.success('Course Diajukan', 'Course dikirim ke antrean review Admin.');
      await load();
    } catch (e) {
      void showAlert.error('Gagal Mengajukan Course', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendCourseToReviewer(event) {
    event.preventDefault();
    if (!contentCompleteness.isComplete) {
      void showAlert.warning(
        'Konten Course Belum Lengkap',
        `Wajib melengkapi seluruh komponen berikut sebelum mengirim ke Reviewer:\n• ${contentCompleteness.missing.join('\n• ')}`
      );
      return;
    }
    if (!selectedReviewerEmail) {
      void showAlert.warning('Pilih Reviewer', 'Pilih akun reviewer aktif terlebih dahulu.');
      return;
    }
    setBusy(true);
    try {
      const res = await api(`/courses/${id}/send-to-reviewer`, {
        method: 'POST',
        body: JSON.stringify({ reviewerEmail: selectedReviewerEmail, adminComment: adminReviewComment }),
      });
      const delivery = res.emailDelivery || {};
      const messageIdSuffix = delivery.messageId ? ` (Message-ID: ${delivery.messageId})` : '';
      if (res.emailSent) {
        void showAlert.success(
          'Undangan Email Reviewer Terkirim',
          `Course dikirim ke ${res.reviewer_name} (${res.reviewer_email || selectedReviewerEmail}). Server SMTP menerima email${messageIdSuffix}.`
        );
      } else {
        void showAlert.warning(
          'Course Masuk Antrean, Email Tidak Terkirim',
          `Course sudah masuk ke antrean portal Reviewer (${res.reviewer_name}), tetapi pengiriman email ke ${res.reviewer_email || selectedReviewerEmail} GAGAL: ${delivery.error || 'Periksa alamat email reviewer & konfigurasi SMTP.'}`
        );
      }
      setAdminReviewComment('');
      setEmailCheckReport(null);
      await load();
    } catch (e) {
      void showAlert.error('Gagal Mengirim ke Reviewer', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function verifySelectedReviewerEmail() {
    if (!selectedReviewerEmail) {
      void showAlert.warning('Pilih Reviewer', 'Pilih akun reviewer terlebih dahulu untuk memeriksa validitas email.');
      return;
    }
    setVerifyingEmail(true);
    setEmailCheckReport(null);
    try {
      const res = await api('/courses/verify-reviewer-email', {
        method: 'POST',
        body: JSON.stringify({ email: selectedReviewerEmail }),
      });
      const report = res.report || null;
      setEmailCheckReport(report);
      if (report?.deliverable) {
        void showAlert.success(
          'Email Reviewer Valid & Siap Kirim',
          `Domain "${report.domain}" memiliki MX record aktif (${(report.checks?.mxHosts || []).slice(0, 2).join(', ')}) dan koneksi SMTP terverifikasi.`
        );
      } else {
        void showAlert.warning(
          'Email Reviewer Tidak Dapat Menerima Email',
          report?.error || 'Domain email tidak memiliki MX record aktif atau SMTP gagal terhubung.'
        );
      }
    } catch (e) {
      void showAlert.error('Gagal Memeriksa Email', e.message);
    } finally {
      setVerifyingEmail(false);
    }
  }

  async function publishEntireCourse() {
    if (!contentCompleteness.isComplete) {
      void showAlert.warning(
        'Konten Course Belum Lengkap',
        `Wajib melengkapi seluruh komponen berikut sebelum mempublikasikan course:\n• ${contentCompleteness.missing.join('\n• ')}`
      );
      return;
    }
    setBusy(true);
    try {
      const res = await api(`/courses/${id}/publish`, { method: 'POST', body: '{}' });
      const totalActive = Number(res.totalEnrolled ?? res.enrolled ?? 0);
      void showAlert.success(
        'Course Dipublikasikan',
        `Course aktif di portal Student (${totalActive} student terdaftar aktif).`
      );
      await load();
    } catch (e) {
      void showAlert.error('Gagal Mempublikasikan Course', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitMaterial(event, sessionId) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/material-workflow/sessions/${sessionId}/submissions`, {
        method: 'POST',
        body: new FormData(form),
      });
      form.reset();
      setNotice('Materi berhasil diajukan untuk persetujuan Admin.');
      void showAlert.success('Materi Berhasil Diajukan', 'Materi telah dikirimkan ke antrean persetujuan Admin LMS.');
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Mengajukan Materi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function openSubmissionFile(submissionId) {
    try {
      const response = await fetchApi(`/material-workflow/submissions/${submissionId}/file`, {
        credentials: 'include',
        timeoutMs: 60000,
      });
      if (!response.ok) throw new Error('File tidak dapat dibuka.');
      const url = URL.createObjectURL(await response.blob());
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Membuka File', e.message);
    }
  }

  async function sendReview(event, submissionId) {
    event.preventDefault();
    const form = event.currentTarget;
    const reviewerEmail = new FormData(form).get('reviewerEmail');
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await api(`/material-workflow/submissions/${submissionId}/send-review`, {
        method: 'POST',
        body: JSON.stringify({ reviewerEmail }),
      });
      setNotice(response.message);
      void showAlert.success(
        'Undangan Review Terkirim',
        response.message || 'Tautan peninjauan materi telah dikirimkan ke reviewer.'
      );
      form.reset();
      setShowAddSessionModal(false);
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Mengirim Review', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function publish(submissionId) {
    const confirmed = await showAlert.confirm({
      title: 'Terbitkan Materi ke Siswa?',
      text: 'Materi ini akan disinkronisasikan ke portal siswa dan langsung dapat dipelajari.',
      confirmText: 'Ya, Terbitkan Sekarang',
      cancelText: 'Batal',
      icon: 'question',
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await api(`/material-workflow/submissions/${submissionId}/publish`, {
        method: 'POST',
        body: '{}',
      });
      setNotice(response.message);
      void showAlert.success('Materi Diterbitkan', response.message || 'Materi berhasil dipublikasikan untuk student.');
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menerbitkan Materi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminReject(e) {
    e.preventDefault();
    if (!rejectingSubmission || !rejectComment.trim()) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api(`/material-workflow/submissions/${rejectingSubmission.submission_id}/admin-reject`, {
        method: 'POST',
        body: JSON.stringify({ comment: rejectComment.trim() }),
      });
      setNotice(result.message);
      void showAlert.success('Materi Dikembalikan', result.message || 'Catatan perbaikan telah dikirim ke trainer.');
      setRejectingSubmission(null);
      setRejectComment('');
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menolak Materi', e.message);
    } finally {
      setBusy(false);
    }
  }

  // Returns a published or reviewer-queued course to draft so staff can edit content.
  async function unpublishCourseForEdit() {
    const isInReviewerQueue = ['pending_review', 'pending_admin'].includes(course?.review_status || 'draft');
    const withdrawalTitle = isInReviewerQueue ? 'Tarik Course dari Reviewer?' : 'Tarik Course dari Publikasi?';
    const withdrawalDescription = isInReviewerQueue
      ? `Course "${course.title}" akan ditarik dari antrean Reviewer dan dikembalikan ke Draft agar dapat diedit. Setelah selesai, ajukan kembali untuk review.`
      : `Course "${course.title}" akan dikembalikan ke status Draft agar dapat diedit (sampul, sesi, materi, target peserta, dan Post Test/Quiz).`;
    const activeWarning =
      activeLearnersCount > 0
        ? ` Saat ini ada ${activeLearnersCount} student aktif yang sedang mengikuti course ini. Student akan menerima notifikasi dan progres belajar mereka tetap tersimpan aman.`
        : '';
    const confirmed = await showAlert.confirm({
      title: withdrawalTitle,
      text: `${withdrawalDescription}${isInReviewerQueue ? '' : activeWarning} Setelah selesai mengedit, Anda perlu mengajukan persetujuan Reviewer sebelum mempublikasikan ulang.`,
      confirmText: isInReviewerQueue ? 'Ya, Tarik dari Reviewer' : 'Ya, Tarik dari Publikasi',
      cancelText: 'Batal',
      danger: true,
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api(`/courses/${id}/unpublish`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      function buildUnpublishFeedback(isInReviewerQueue, affected) {
        if (isInReviewerQueue) {
          return {
            notice:
              'Course berhasil ditarik dari antrean Reviewer ke status Draft. Anda sekarang dapat mengedit course ini.',
            alertTitle: 'Course Ditarik dari Reviewer',
            alertText: 'Course kini dalam mode Draft dan siap diedit. Setelah selesai, ajukan kembali untuk review.',
          };
        }
        if (affected > 0) {
          return {
            notice: `Course berhasil ditarik dari publikasi (${affected} student aktif telah dinotifikasi). Anda sekarang dapat mengedit course ini.`,
            alertTitle: 'Publikasi Ditarik',
            alertText: `Course kini dalam mode Draft dan siap diedit. ${affected} student aktif menerima notifikasi pembaruan.`,
          };
        }
        return {
          notice: 'Course berhasil ditarik dari publikasi ke status Draft. Anda sekarang dapat mengedit course ini.',
          alertTitle: 'Publikasi Ditarik',
          alertText: 'Course kini dalam mode Draft dan semua menu penyuntingan sudah terbuka.',
        };
      }

      const affected = Number(res.active_students_affected || 0);
      const feedback = buildUnpublishFeedback(isInReviewerQueue, affected);
      setNotice(feedback.notice);
      void showAlert.success(feedback.alertTitle, feedback.alertText);
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menarik Publikasi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteCurrentCourse() {
    if (!isAdmin || !course) return;
    const learnerHint =
      activeLearnersCount > 0
        ? ` Saat ini ada ${activeLearnersCount} student aktif yang sedang mengikuti course ini.`
        : '';
    const confirmed = await showAlert.confirm({
      title: 'Hapus Course Permanen?',
      text: `Course "${course.title}" (${course.course_code}) beserta seluruh sesi, materi, soal Pretest/Quiz/Post Test, forum, dan data enrollment terkait akan dihapus permanen.${learnerHint} Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Ya, Hapus Course',
      cancelText: 'Batal',
      danger: true,
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    try {
      await api(`/courses/${id}`, { method: 'DELETE' });
      await showAlert.success(
        'Course Dihapus',
        `Course "${course.title}" (${course.course_code}) telah dihapus permanen dari sistem.`
      );
      navigate('/courses', { replace: true });
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menghapus Course', e.message);
    } finally {
      setBusy(false);
    }
  }

  return {
    submitCourseForReview,
    sendCourseToReviewer,
    verifySelectedReviewerEmail,
    publishEntireCourse,
    submitMaterial,
    openSubmissionFile,
    sendReview,
    publish,
    handleAdminReject,
    unpublishCourseForEdit,
    deleteCurrentCourse,
  };
}
