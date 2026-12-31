const fs = require('node:fs');
const path = require('node:path');

const LOGO_LIGHT_B64 = readLogoBase64('denso-vector-logo.png');
const LOGO_DARK_B64 = readLogoBase64('denso-vector-logo-dark.png');

function readLogoBase64(filename) {
  try {
    return fs.readFileSync(path.join(__dirname, 'assets', filename)).toString('base64');
  } catch {
    return '';
  }
}

const PAGE_TUPLES = {
  400: ['Permintaan Tidak Valid', 'Format permintaan tidak valid atau tidak dapat dibaca.'],
  401: ['Tidak Terautentikasi', 'Sesi Anda belum aktif atau telah berakhir. Silakan masuk kembali untuk melanjutkan.'],
  403: ['Akses Ditolak', 'Anda tidak memiliki izin untuk mengakses halaman atau melakukan tindakan ini.'],
  404: [
    'Halaman Tidak Ditemukan',
    'Halaman yang Anda cari tidak tersedia, telah dipindahkan, atau alamat URL tidak valid.',
  ],
  413: ['Request Terlalu Besar', 'Ukuran data yang dikirim melebihi batas server. Kurangi ukuran lalu coba lagi.'],
  429: [
    'Terlalu Banyak Permintaan',
    'Anda mengirim terlalu banyak permintaan dalam waktu singkat. Silakan tunggu beberapa saat.',
  ],
  500: [
    'Kesalahan Aplikasi',
    'Terjadi gangguan tak terduga saat memproses permintaan ini. Muat ulang halaman atau coba lagi.',
  ],
  503: ['Layanan Sedang Tidak Tersedia', 'Server sedang dalam pemeliharaan atau tidak dapat dihubungi saat ini.'],
};

// Browsers send Accept: text/html,...; API clients (fetch/axios) send */* or json.
function wantsHtml(req) {
  return String(req?.headers?.accept || '').includes('text/html');
}

function escapeHtml(value) {
  return String(value).replaceAll(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c]
  );
}

function renderBrandMarkup() {
  if (LOGO_LIGHT_B64 && LOGO_DARK_B64) {
    return `<picture>
      <source srcset="data:image/png;base64,${LOGO_DARK_B64}" media="(prefers-color-scheme: dark)">
      <img src="data:image/png;base64,${LOGO_LIGHT_B64}" alt="Logo DENSO" width="40" height="40">
    </picture>`;
  }
  return '<div class="brand-fallback">DENSO &middot; LMS</div>';
}

function errorHtml(status, message) {
  const code = Number(status) || 500;
  const [title, fallbackMessage] = PAGE_TUPLES[code] || PAGE_TUPLES[500];
  const text = String(message || '').trim() || fallbackMessage;
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#d71920">
<title>${code} - ${escapeHtml(title)} | DENSO LMS</title>
<style>
  *, *::before, *::after { box-sizing:border-box; }
  body { margin:0; min-height:100vh; min-height:100dvh; display:flex; align-items:center; justify-content:center; padding:24px;
         background:#f8f7f5; color:#25292e; font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif; -webkit-font-smoothing:antialiased; }
  .card { width:100%; max-width:512px; background:#fff; border:1px solid #e2dfda; border-radius:16px; padding:32px 24px; text-align:center; box-shadow:0 1px 2px rgba(0,0,0,.05); }
  .logo-wrap { margin-bottom:24px; display:flex; justify-content:center; }
  .logo-wrap img { height:40px; width:auto; object-fit:contain; display:block; }
  .brand-fallback { font-weight:800; letter-spacing:.08em; color:#d71920; font-size:20px; }
  .badge { display:inline-flex; align-items:center; justify-content:center; margin:0 auto 16px; padding:6px 16px; border-radius:9999px;
           border:1px solid #fecaca; background:#fef2f2; color:#d71920; font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;
           font-size:14px; font-weight:700; letter-spacing:.1em; }
  h1 { margin:0; font-size:24px; font-weight:700; line-height:1.25; letter-spacing:-.025em; color:#0f172a; }
  p { margin:12px 0 0; font-size:14px; line-height:1.625; color:#475569; }
  .actions { margin-top:32px; display:flex; flex-direction:column-reverse; align-items:center; justify-content:center; gap:12px; }
  .btn { width:100%; height:40px; display:inline-flex; align-items:center; justify-content:center; border-radius:9999px;
         font-size:14px; font-weight:600; text-decoration:none; transition:background-color .15s ease; cursor:pointer; }
  .btn-secondary { padding:0 20px; border:1px solid #cbd5e1; background:#fff; color:#334155; }
  .btn-secondary:hover { background:#f8fafc; }
  .btn-primary { padding:0 24px; border:1px solid transparent; background:#d71920; color:#fff; }
  .btn-primary:hover { background:#b9141b; }
  @media (min-width: 640px) {
    .card { padding:40px; }
    h1 { font-size:30px; }
    .actions { flex-direction:row; }
    .btn { width:auto; }
  }
  @media (prefers-color-scheme: dark) {
    body { background:#121212; color:#f1f5f9; }
    .card { background:#1a1a1a; border-color:#2e2e2e; box-shadow:none; }
    .badge { background:rgba(69,10,10,.4); border-color:rgba(127,29,29,.5); color:#f87171; }
    h1 { color:#fff; }
    p { color:#94a3b8; }
    .btn-secondary { border-color:#3f3f3f; background:#242424; color:#dedede; }
    .btn-secondary:hover { background:#2e2e2e; }
  }
</style>
</head>
<body>
  <main class="card" role="main">
    <div class="logo-wrap">${renderBrandMarkup()}</div>
    <div class="badge">ERROR ${code}</div>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(text)}</p>
    <div class="actions">
      <a class="btn btn-secondary" href="https://student.dimaserlan.my.id">Ke Portal Student</a>
      <a class="btn btn-primary" href="/">Coba Lagi</a>
    </div>
  </main>
</body>
</html>`;
}

function sendErrorPage(res, status, message) {
  return res
    .status(Number(status) || 500)
    .type('html')
    .send(errorHtml(status, message));
}

module.exports = { wantsHtml, sendErrorPage, errorHtml };
