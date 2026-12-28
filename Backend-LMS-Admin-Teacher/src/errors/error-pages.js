const PAGE_TUPLES = {
  400: ['Permintaan Tidak Valid', 'Format permintaan tidak valid atau tidak dapat dibaca.'],
  401: ['Tidak Terautentikasi', 'Sesi Anda belum aktif atau telah berakhir. Silakan masuk kembali untuk melanjutkan.'],
  403: ['Akses Ditolak', 'Anda tidak memiliki izin untuk mengakses halaman atau melakukan tindakan ini.'],
  404: ['Halaman Tidak Ditemukan', 'Halaman yang Anda cari tidak tersedia, telah dipindahkan, atau alamat URL tidak valid.'],
  413: ['Request Terlalu Besar', 'Ukuran data yang dikirim melebihi batas server. Kurangi ukuran lalu coba lagi.'],
  429: ['Terlalu Banyak Permintaan', 'Anda mengirim terlalu banyak permintaan dalam waktu singkat. Silakan tunggu beberapa saat.'],
  500: ['Kesalahan Aplikasi', 'Terjadi gangguan tak terduga saat memproses permintaan ini. Muat ulang halaman atau coba lagi.'],
  503: ['Layanan Sedang Tidak Tersedia', 'Server sedang dalam pemeliharaan atau tidak dapat dihubungi saat ini.']
};

// Browsers send Accept: text/html,...; API clients (fetch/axios) send */* or json.
function wantsHtml(req) {
  return String(req?.headers?.accept || '').includes('text/html');
}

function escapeHtml(value) {
  return String(value).replaceAll(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function errorHtml(status, message) {
  const code = Number(status) || 500;
  const [title, fallbackMessage] = PAGE_TUPLES[code] || PAGE_TUPLES[500];
  const text = String(message || '').trim() || fallbackMessage;
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ERROR ${code} · DENSO LMS</title>
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px;
         background:#f8fafc; color:#0f172a; font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif; }
  @media (prefers-color-scheme: dark) {
    body { background:#121212; color:#e5e7eb; }
    .card { background:#1a1a1a; border-color:#2e2e2e; }
    .badge { background:rgba(220,38,38,.12); border-color:rgba(220,38,38,.4); color:#f87171; }
    .foot { color:#9ca3af; border-color:#2e2e2e; }
    p { color:#9ca3af; }
  }
  .card { width:100%; max-width:520px; background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:40px 32px; text-align:center; box-shadow:0 1px 2px rgba(0,0,0,.05); }
  .brand { font-weight:800; letter-spacing:.08em; color:#dc2626; font-size:20px; margin-bottom:24px; }
  .badge { display:inline-block; border:1px solid #fecaca; background:#fef2f2; color:#dc2626; border-radius:999px; padding:6px 16px; font-family:ui-monospace,monospace; font-weight:700; letter-spacing:.15em; font-size:13px; margin-bottom:16px; }
  h1 { font-size:26px; margin:0 0 12px; letter-spacing:-.02em; }
  p { font-size:14px; line-height:1.6; color:#64748b; margin:0; }
  .foot { margin-top:32px; border-top:1px solid #f1f5f9; padding-top:16px; font-size:12px; color:#94a3b8; }
</style>
</head>
<body>
  <main class="card">
    <div class="brand">DENSO · LMS</div>
    <div class="badge">ERROR ${code}</div>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(text)}</p>
    <div class="foot">DENSO Learning Management System · Kode Status HTTP ${code}</div>
  </main>
</body>
</html>`;
}

function sendErrorPage(res, status, message) {
  return res.status(Number(status) || 500).type('html').send(errorHtml(status, message));
}

module.exports = { wantsHtml, sendErrorPage, errorHtml };
