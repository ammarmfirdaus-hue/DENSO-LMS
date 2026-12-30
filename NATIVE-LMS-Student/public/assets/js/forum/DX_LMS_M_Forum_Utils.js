// Shared UI, attachment, dropzone, and image compression utilities for the Student forum client.
(() => {
  'use strict';

  const MAX_IMAGE_EDGE = 1920;
  const SMALL_IMAGE_LIMIT = 360 * 1024;
  const MAX_IMAGE_SOURCE_SIZE = 25 * 1024 * 1024;
  const WEBP_MIME = 'image/webp';

  const dateText = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.valueOf())
      ? ''
      : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  };

  const formatBytes = (bytes) => {
    const num = Number(bytes || 0);
    if (!num) return '';
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
  };

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function icon(name, className = 'text-[16px]') {
    const span = make('span', `material-symbols-outlined ${className}`, name);
    span.setAttribute('aria-hidden', 'true');
    return span;
  }

  function openLightbox(src, alt) {
    if (window.DLS_IMAGE_PREVIEW && typeof window.DLS_IMAGE_PREVIEW.open === 'function') {
      window.DLS_IMAGE_PREVIEW.open(src, alt || 'Lampiran diskusi');
      return;
    }
    const overlay = make('div', 'fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    const closeBtn = make('button', 'absolute right-4 top-4 grid size-10 cursor-pointer place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Tutup gambar');
    closeBtn.append(icon('close', 'text-[22px]'));

    const img = document.createElement('img');
    img.src = src;
    img.alt = alt || 'Lampiran diskusi';
    img.className = 'max-h-[88vh] max-w-[92vw] rounded-2xl border border-white/15 bg-slate-900 object-contain shadow-2xl';

    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const close = () => { document.removeEventListener('keydown', onKey); overlay.remove(); };
    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    document.addEventListener('keydown', onKey);

    overlay.append(closeBtn, img);
    document.body.append(overlay);
  }

  function renderAttachment(apiBase, path, alt) {
    if (!path) return null;
    const src = `${apiBase}${path}`;
    const wrap = make('div', 'mt-3 inline-block max-w-full overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50');
    const trigger = make('button', 'group relative block cursor-zoom-in overflow-hidden text-left');
    trigger.type = 'button';
    trigger.setAttribute('aria-label', 'Perbesar gambar lampiran');

    const image = document.createElement('img');
    image.crossOrigin = 'use-credentials';
    image.src = src;
    image.alt = alt || 'Lampiran diskusi';
    image.loading = 'lazy';
    image.className = 'max-h-[340px] w-auto max-w-full object-contain transition duration-200 group-hover:scale-[1.01]';

    const hint = make('span', 'pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-1 text-[10px] font-semibold text-white opacity-0 transition group-hover:opacity-100');
    hint.append(icon('zoom_in', 'text-[13px]'), make('span', '', 'Perbesar'));

    trigger.addEventListener('click', () => openLightbox(src, alt));
    trigger.append(image, hint);
    wrap.append(trigger);
    return wrap;
  }

  function resolveAvatarTone(role) {
    if (role === 'teacher') return 'bg-indigo-600 text-white ring-indigo-200 dark:ring-indigo-900';
    if (role === 'admin') return 'bg-slate-800 text-white ring-slate-200 dark:ring-slate-700';
    return 'bg-linear-to-br from-[#DC2626] to-[#B91C1C] text-white ring-red-100 dark:ring-red-950';
  }

  function resolveAvatarSrc(path, apiBase) {
    if (/^(https?:)?\/\//i.test(path) || path.startsWith('/uploads/')) return path;
    let cleanApiBase = String(apiBase || '');
    while (cleanApiBase.endsWith('/')) cleanApiBase = cleanApiBase.slice(0, -1);
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${cleanApiBase}${normalizedPath}`;
  }

  // Renders the author avatar: profile photo when provided, falling back to the role-tinted initial.
  function authorAvatar(name, role, avatar, apiBase) {
    const initial = Array.from((name || 'U').trim())[0]?.toLocaleUpperCase('id') || 'U';
    const tone = resolveAvatarTone(role);
    const fallback = () => make('span', `grid size-10 shrink-0 place-items-center rounded-xl text-sm font-bold ring-2 ${tone}`, initial);
    const path = String(avatar || '').trim();
    if (!path) return fallback();
    const img = document.createElement('img');
    img.src = resolveAvatarSrc(path, apiBase);
    img.alt = name || 'Foto profil';
    img.loading = 'lazy';
    img.className = 'size-10 shrink-0 rounded-xl object-cover ring-2 ring-slate-200 dark:ring-slate-700';
    img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
    return img;
  }

  function roleBadge(role) {
    if (role === 'teacher') {
      const badge = make('span', 'inline-flex shrink-0 items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10.5px] font-bold text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300');
      badge.append(icon('verified', 'text-[12px]'), make('span', '', 'Pengajar'));
      return badge;
    }
    if (role === 'admin') {
      const badge = make('span', 'inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10.5px] font-bold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300');
      badge.append(icon('shield_person', 'text-[12px]'), make('span', '', 'Admin'));
      return badge;
    }
    return make('span', 'inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300', 'Student');
  }

  function createLikeButton(type, id, count, liked, { readOnly, onLike }) {
    const btn = make(
      'button',
      `inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 ${
        liked
          ? 'border-red-200 bg-red-50 text-[#DC2626] dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-300'
          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-red-200 hover:bg-red-50/70 hover:text-[#DC2626] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
      }`
    );
    btn.type = 'button';
    btn.disabled = readOnly;
    btn.append(icon(liked ? 'thumb_up' : 'thumb_up_off_alt', 'text-[15px]'), make('span', 'tabular-nums', `${count || 0} Suka`));
    btn.addEventListener('click', () => { void onLike(type, id); });
    return btn;
  }

  // Renders the drag-and-drop image picker with live preview and remove button.
  function createImageDropzone(inputName = 'image') {
    let previewUrl = '';
    const wrapper = make('div', 'space-y-2');
    const input = document.createElement('input');
    input.type = 'file';
    input.name = inputName;
    input.accept = 'image/jpeg,image/png,image/gif,image/webp';
    input.className = 'sr-only';

    const dropBar = make('div', 'flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-3.5 py-2.5 transition hover:border-[#DC2626]/60 hover:bg-red-50/30 dark:border-slate-700 dark:bg-slate-800/50');
    const pickBtn = make('button', 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-red-300 hover:text-[#DC2626] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200');
    pickBtn.type = 'button';
    pickBtn.append(icon('add_photo_alternate', 'text-[16px] text-[#DC2626]'), make('span', '', 'Lampirkan Gambar'));
    dropBar.append(pickBtn, make('span', 'text-[11px] text-slate-500 dark:text-slate-400', 'JPG, PNG, WEBP, GIF · maks. 1920 px · maks. 5 MB'));

    const previewCard = make('div', 'hidden flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800');
    const previewLeft = make('div', 'flex min-w-0 items-center gap-3');
    const thumb = document.createElement('img');
    thumb.alt = 'Pratinjau gambar';
    thumb.className = 'size-12 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700';
    const fileInfo = make('div', 'min-w-0');
    const fileNameEl = make('p', 'truncate text-xs font-semibold text-slate-800 dark:text-slate-100');
    const fileSizeEl = make('p', 'text-[10.5px] text-slate-500 dark:text-slate-400');
    fileInfo.append(fileNameEl, fileSizeEl);
    previewLeft.append(thumb, fileInfo);

    const removeBtn = make('button', 'inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 transition hover:bg-red-100 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-300');
    removeBtn.type = 'button';
    removeBtn.append(icon('close', 'text-[14px]'), make('span', '', 'Hapus'));
    previewCard.append(previewLeft, removeBtn);

    function syncPreview() {
      const f = input.files?.[0];
      if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = ''; }
      if (f && (!/^image\/(jpeg|png|gif|webp)$/i.test(f.type) || f.size > 5 * 1024 * 1024)) {
        const msg = !/^image\/(jpeg|png|gif|webp)$/i.test(f.type)
          ? 'Format gambar harus JPG, PNG, GIF, atau WebP.'
          : 'Ukuran gambar lampiran maksimal 5 MB.';
        input.value = '';
        previewCard.classList.add('hidden');
        dropBar.classList.remove('hidden');
        if (window.Swal?.fire) {
          void window.Swal.fire({ icon: 'warning', title: 'Lampiran Tidak Valid', text: msg });
        } else if (window.alert) {
          window.alert(msg);
        } else {
          // No dialog handler available.
        }
        return;
      }
      if (!f) {
        previewCard.classList.add('hidden');
        dropBar.classList.remove('hidden');
        return;
      }
      previewUrl = URL.createObjectURL(f);
      thumb.src = previewUrl;
      fileNameEl.textContent = f.name;
      fileSizeEl.textContent = `${formatBytes(f.size)} · maks. 1920 px · maks. 5 MB`;
      previewCard.classList.remove('hidden');
      dropBar.classList.add('hidden');
    }

    function clearFile() { input.value = ''; syncPreview(); }

    pickBtn.addEventListener('click', () => input.click());
    input.addEventListener('change', syncPreview);
    removeBtn.addEventListener('click', clearFile);
    dropBar.addEventListener('dragover', (e) => { e.preventDefault(); dropBar.classList.add('border-[#DC2626]', 'bg-red-50/40'); });
    dropBar.addEventListener('dragleave', () => { dropBar.classList.remove('border-[#DC2626]', 'bg-red-50/40'); });
    dropBar.addEventListener('drop', (e) => {
      e.preventDefault();
      dropBar.classList.remove('border-[#DC2626]', 'bg-red-50/40');
      const dropped = e.dataTransfer?.files?.[0];
      if (dropped && /^image\/(jpeg|png|gif|webp)$/i.test(dropped.type)) {
        const dt = new DataTransfer();
        dt.items.add(dropped);
        input.files = dt.files;
        syncPreview();
      }
    });

    wrapper.append(input, dropBar, previewCard);
    return { element: wrapper, input, clear: clearFile };
  }

  function forumAscii(bytes, offset, length) {
    return String.fromCodePoint(...bytes.subarray(offset, offset + length));
  }

  async function isAnimatedWebP(file) {
    try {
      const bytes = new Uint8Array(await file.slice(0, 64 * 1024).arrayBuffer());
      if (forumAscii(bytes, 0, 4) !== 'RIFF' || forumAscii(bytes, 8, 4) !== 'WEBP') return false;
      const viewBuf = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      let offset = 12;
      while (offset + 8 <= bytes.length) {
        const chunk = forumAscii(bytes, offset, 4);
        if (chunk === 'ANIM' || chunk === 'ANMF') return true;
        offset += 8 + viewBuf.getUint32(offset + 4, true);
        if (offset % 2 !== 0) offset += 1;
      }
    } catch { /* fallback */ }
    return false;
  }

  // Resizes and converts large static images (JPEG/PNG/WebP) to WebP before uploading.
  async function compressForumImage(file) {
    if (!(file instanceof File) || !['image/jpeg', 'image/png', WEBP_MIME].includes(file.type) || file.size > MAX_IMAGE_SOURCE_SIZE) return file;
    if (file.type === 'image/gif' || (file.type === WEBP_MIME && (await isAnimatedWebP(file)))) return file;
    let image;
    let imageUrl = '';
    try {
      if (typeof createImageBitmap === 'function') {
        image = await createImageBitmap(file);
      } else {
        imageUrl = URL.createObjectURL(file);
        image = new Image();
        image.decoding = 'async';
        image.src = imageUrl;
        await image.decode();
      }
      const width = image.width || image.naturalWidth;
      const height = image.height || image.naturalHeight;
      if (!width || !height || (file.size <= SMALL_IMAGE_LIMIT && Math.max(width, height) <= MAX_IMAGE_EDGE)) return file;

      const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d', { alpha: true });
      if (!context) return file;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      const qualities = [0.88, 0.84, 0.8];
      for (let qi = 0; qi < qualities.length; qi += 1) {
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, WEBP_MIME, qualities[qi]));
        if (blob?.type !== WEBP_MIME || blob.size >= file.size) return file;
        if (blob.size <= 2 * 1024 * 1024 || qi === qualities.length - 1) {
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'forum-image';
          return new File([blob], `${baseName}.webp`, { type: WEBP_MIME, lastModified: file.lastModified });
        }
      }
    } catch {
      // Fall back to original attachment
    } finally {
      image?.close?.();
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    }
    return file;
  }

  async function formBody(form, fields) {
    const data = new FormData(form);
    const image = data.get('image');
    if (image instanceof File && image.size > 0) {
      data.set('image', await compressForumImage(image));
      return data;
    }
    return JSON.stringify(Object.fromEntries(fields.map((name) => [name, data.get(name)])));
  }

  window.DlsForumUtils = {
    make,
    icon,
    dateText,
    renderAttachment,
    authorAvatar,
    roleBadge,
    createLikeButton,
    createImageDropzone,
    formBody,
  };
})();

