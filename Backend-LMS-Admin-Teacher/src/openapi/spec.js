// Generates the OpenAPI 3.1.0 JSON specification for Admin / CI API contract integration.
function buildOpenApiSpec(serverUrl = '/api/v1') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'DENSO LMS Enterprise API',
      version: '2.0.0',
      description:
        'API untuk Portal Admin/Teacher/Reviewer, Portal Student, SCORM/xAPI, Verifikasi Sertifikat QR, dan Observability.',
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        cookieAuth: { type: 'apiKey', in: 'cookie', name: 'dls_sso' },
      },
    },
    security: [{ bearerAuth: [] }, { cookieAuth: [] }],
    paths: {
      '/auth/login': {
        post: { tags: ['Auth'], summary: 'Login staff/student (mengembalikan pendingToken bila MFA aktif)' },
      },
      '/auth/refresh': {
        post: { tags: ['Auth'], summary: 'Rotasi Refresh Token & deteksi penggunaan ulang (reuse detection)' },
      },
      '/auth/logout': { post: { tags: ['Auth'], summary: 'Keluar sesi saat ini dan mencabut refresh token' } },
      '/auth/logout-all': {
        post: { tags: ['Auth'], summary: 'Keluar dari seluruh perangkat dan naikkan token_version' },
      },
      '/auth/2fa/verify': { post: { tags: ['Auth MFA'], summary: 'Verifikasi 6-digit OTP Email untuk login staf' } },
      '/auth/2fa/status': { get: { tags: ['Auth MFA'], summary: 'Status 2FA Email OTP akun staf' } },
      '/auth/2fa/enable-request': {
        post: { tags: ['Auth MFA'], summary: 'Kirim OTP aktivasi 2FA ke email akun staf' },
      },
      '/auth/2fa/enable-confirm': { post: { tags: ['Auth MFA'], summary: 'Konfirmasi OTP & aktifkan 2FA staf' } },
      '/auth/2fa/disable': { post: { tags: ['Auth MFA'], summary: 'Nonaktifkan 2FA dengan verifikasi kata sandi' } },
      '/courses': {
        get: { tags: ['Courses'], summary: 'Daftar course (mendukung validity_days & prerequisite_course_ids)' },
        post: { tags: ['Courses'], summary: 'Buat course baru' },
      },
      '/material-workflow/presign-upload': {
        post: { tags: ['Media & Storage'], summary: 'Dapatkan Pre-signed S3 PUT URL atau mode local' },
      },
      '/material-workflow/submissions/{id}/transcode-hls': {
        post: { tags: ['Media & Storage'], summary: 'Antrekan transcode video adaptif HLS (.m3u8)' },
      },
      '/scorm/packages': {
        get: { tags: ['SCORM / xAPI'], summary: 'Daftar paket SCORM course' },
        post: { tags: ['SCORM / xAPI'], summary: 'Unggah & ekstrak paket .zip SCORM 1.2/2004' },
      },
      '/scorm/runtime/{packageId}': {
        get: { tags: ['SCORM / xAPI'], summary: 'Muat CMI state attempt SCORM' },
        post: { tags: ['SCORM / xAPI'], summary: 'Simpan CMI state & status kelulusan SCORM' },
      },
      '/scorm/xapi/statements': {
        get: { tags: ['SCORM / xAPI'], summary: 'Riwayat xAPI statements' },
        post: { tags: ['SCORM / xAPI'], summary: 'Catat statement pembelajaran xAPI' },
      },
      '/public/certificates/verify/{code}': {
        get: {
          tags: ['Public Verification'],
          security: [],
          summary: 'Verifikasi publik keaslian sertifikat & tanggal kedaluwarsa (tanpa login)',
        },
      },
      '/certificates': {
        get: { tags: ['Certificates'], summary: 'Daftar & cetak PDF sertifikat karyawan (dengan QR verifikasi)' },
      },
      '/grades': { get: { tags: ['Grades'], summary: 'Rekap nilai, koreksi manual & pelepasan nilai' } },
      '/quizzes': { get: { tags: ['Quizzes'], summary: 'Manajemen Pre-Test, Evaluation, dan Post-Test' } },
      '/users': { get: { tags: ['Users & RBAC'], summary: 'Manajemen pengguna Admin, Teacher, Reviewer & Student' } },
      '/roles': { get: { tags: ['Users & RBAC'], summary: 'Katalog izin RBAC & log audit perubahan' } },
      '/jobs': { get: { tags: ['Jobs'], summary: 'Antrean pekerjaan latar belakang & SSE progress' } },
    },
  };
}

module.exports = { buildOpenApiSpec };
