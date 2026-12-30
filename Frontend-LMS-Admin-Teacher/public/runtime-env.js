// Optional runtime API override for static hosting (e.g. Cloudflare Tunnel / cPanel).
// Leave empty for local Vite dev or build-time VITE_API_BASE_URL.
(() => {
  const currentHost = typeof window === 'undefined' ? '' : window.location.hostname;
  const isDimasDomain = currentHost === 'dimaserlan.my.id' || currentHost.endsWith('.dimaserlan.my.id');
  window.__DLS_API_BASE_URL__ =
    window.__DLS_API_BASE_URL__ || (isDimasDomain ? 'https://api.dimaserlan.my.id/api/v1' : '');
  window.__DLS_STUDENT_APP_URL__ =
    window.__DLS_STUDENT_APP_URL__ || (isDimasDomain ? 'https://student.dimaserlan.my.id' : '');
})();
