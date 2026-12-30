(function () {
  var CACHE_KEY = 'dls_student_support_chat_cache_v1';
  var CACHE_TTL_MS = 6 * 60 * 60 * 1000; // Expire cached messages after six hours idle.
  var CHAT_POS_KEY = 'dls_student_chat_bubble_pos_v2';

  // Restores recent chat messages from localStorage, clearing them if past CACHE_TTL_MS.
  function readCache() {
    var result = { lastActivityAt: 0, cutoffAt: 0, messages: [] };
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return result;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return result;
      var savedActivity = Number(parsed.lastActivityAt || 0);
      var savedCutoff = Number(parsed.cutoffAt || 0);
      if (savedActivity > 0 && Date.now() - savedActivity >= CACHE_TTL_MS) {
        result.cutoffAt = Date.now();
        result.lastActivityAt = 0;
        result.messages = [];
        writeCache(result);
        return result;
      }
      result.lastActivityAt = savedActivity;
      result.cutoffAt = savedCutoff;
      result.messages = Array.isArray(parsed.messages) ? parsed.messages : [];
    } catch {
      // Ignore unavailable or malformed localStorage cache.
    }
    return result;
  }

  function writeCache(state) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        lastActivityAt: state.lastActivityAt,
        cutoffAt: state.cutoffAt,
        messages: (state.messages || []).slice(-100)
      }));
    } catch {
      // Ignore storage quota errors.
    }
  }

  function requestApi(url, options) {
    var opts = { credentials: 'include', ...options };
    if (typeof window.dlsFetch === 'function') {
      return window.dlsFetch(url, opts);
    }
    return fetch(url, opts);
  }

  function formatTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }

  // Anchors the chat popover relative to the dragged launcher button (full-width sheet on mobile).
  function positionChatBox(toggleBtn, chatBox) {
    var bRect = toggleBtn.getBoundingClientRect();
    var winW = window.innerWidth;
    var winH = window.innerHeight;
    var isMobile = winW < 640;

    chatBox.style.position = 'fixed';
    chatBox.style.zIndex = '10040';

    if (isMobile) {
      chatBox.style.left = '12px';
      chatBox.style.right = '12px';
      chatBox.style.width = 'auto';
      chatBox.style.maxWidth = 'calc(100vw - 24px)';
      chatBox.style.height = 'min(520px, calc(100vh - 140px))';
      chatBox.style.top = 'auto';
      chatBox.style.bottom = Math.max(12, Math.min(winH - 120, winH - bRect.top + 8)) + 'px';
      chatBox.style.transformOrigin = 'calc(100% - 24px) 100%';
      return;
    }

    var boxW = 380;
    var boxH = Math.min(540, winH - 32);
    chatBox.style.width = boxW + 'px';
    chatBox.style.maxWidth = 'calc(100vw - 24px)';
    chatBox.style.height = boxH + 'px';

    var openLeft = bRect.left > winW / 2;
    var openUp = bRect.top > winH / 2;

    if (openLeft) {
      var rightDist = Math.max(16, winW - bRect.right);
      chatBox.style.left = 'auto';
      chatBox.style.right = rightDist + 'px';
    } else {
      var leftDist = Math.max(16, bRect.left);
      chatBox.style.left = leftDist + 'px';
      chatBox.style.right = 'auto';
    }

    if (openUp) {
      var bottomDist = Math.max(16, winH - bRect.top + 10);
      if (bottomDist + boxH > winH - 16) {
        bottomDist = Math.max(16, winH - boxH - 16);
      }
      chatBox.style.top = 'auto';
      chatBox.style.bottom = bottomDist + 'px';
    } else {
      var topDist = Math.max(16, bRect.bottom + 10);
      if (topDist + boxH > winH - 16) {
        topDist = Math.max(16, winH - boxH - 16);
      }
      chatBox.style.top = topDist + 'px';
      chatBox.style.bottom = 'auto';
    }

    var originX = openLeft ? 'calc(100% - 22px)' : '22px';
    var originY = openUp ? '100%' : '0%';
    chatBox.style.transformOrigin = originX + ' ' + originY;
  }

  // Builds a single message bubble row DOM element for the support chat transcript.
  function createMessageRow(msg, apiBase) {
    var isStudent = String(msg.sender_role || '').toUpperCase() === 'STUDENT';
    var row = document.createElement('div');
    row.className = 'dls-chat-row ' + (isStudent ? 'is-student' : 'is-admin');

    var bubble = document.createElement('div');
    bubble.className = 'dls-chat-bubble ' + (isStudent ? 'is-student' : 'is-admin');

    if (!isStudent) {
      var senderEl = document.createElement('div');
      senderEl.className = 'dls-chat-sender';
      if (msg.sender_name) senderEl.dataset.noI18n = 'true';
      senderEl.textContent = msg.sender_name || 'Admin Support';
      bubble.appendChild(senderEl);
    }

    if (msg.attachment_path) {
      var base = String(apiBase || '');
      while (base.endsWith('/')) base = base.slice(0, -1);
      var imgSrc = /^https?:\/\//i.test(msg.attachment_path) ? msg.attachment_path : base + msg.attachment_path;
      var imgEl = document.createElement('img');
      imgEl.crossOrigin = 'use-credentials';
      imgEl.src = imgSrc;
      imgEl.alt = 'Lampiran chat';
      imgEl.loading = 'lazy';
      imgEl.style.cssText = 'max-height:190px;max-width:100%;width:auto;border-radius:8px;margin-bottom:6px;object-fit:contain;cursor:zoom-in;display:block;';
      imgEl.addEventListener('click', function () {
        if (window.DLS_IMAGE_PREVIEW && typeof window.DLS_IMAGE_PREVIEW.open === 'function') {
          window.DLS_IMAGE_PREVIEW.open(imgSrc, 'Lampiran chat');
        }
      });
      bubble.appendChild(imgEl);
    }

    if (msg.message_text) {
      var bodyEl = document.createElement('div');
      bodyEl.className = 'dls-chat-text';
      bodyEl.dataset.noI18n = 'true';
      bodyEl.textContent = String(msg.message_text || '');
      bubble.appendChild(bodyEl);
    }

    var timeEl = document.createElement('div');
    timeEl.className = 'dls-chat-time';
    timeEl.textContent = formatTime(msg.created_at) || 'Baru saja';
    bubble.appendChild(timeEl);

    row.appendChild(bubble);
    return row;
  }

  // Constrains the draggable launcher bubble inside viewport bounds (above mobile bottom nav).
  function clampPosition(toggleBtn, x, y) {
    var margin = 12;
    var w = toggleBtn.offsetWidth || 44;
    var h = toggleBtn.offsetHeight || 44;
    var maxX = Math.max(margin, window.innerWidth - w - margin);
    var maxY = Math.max(margin, window.innerHeight - h - margin);
    var bottomNav = document.getElementById('bottomNavBar');
    if (bottomNav && window.innerWidth < 1024 && window.getComputedStyle(bottomNav).display !== 'none') {
      var navTop = bottomNav.getBoundingClientRect().top;
      maxY = Math.min(maxY, Math.max(margin, navTop - h - margin));
    }
    return {
      x: Math.min(Math.max(margin, x), maxX),
      y: Math.min(Math.max(margin, y), maxY)
    };
  }

  /* --- Draggable Launcher Bubble (Identical to Guide Bubble) --- */
  function bindDraggableLauncher(opts) {
    var toggleBtn = opts.toggleBtn;
    var isOpenFn = opts.isOpen;
    var setOpenState = opts.setOpenState;
    var onResizeWhenOpen = opts.onResizeWhenOpen;

    var savedPos = null;
    try {
      var rawPos = localStorage.getItem(CHAT_POS_KEY);
      if (rawPos) savedPos = JSON.parse(rawPos);
    } catch {
      // Ignore invalid or inaccessible stored launcher position.
    }

    if (savedPos && typeof savedPos.x === 'number' && typeof savedPos.y === 'number') {
      var initialClamped = clampPosition(toggleBtn, savedPos.x, savedPos.y);
      toggleBtn.style.left = initialClamped.x + 'px';
      toggleBtn.style.top = initialClamped.y + 'px';
      toggleBtn.style.right = 'auto';
      toggleBtn.style.bottom = 'auto';
    }

    var drag = null;
    var justDragged = false;
    var pointerHandled = false;

    toggleBtn.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      pointerHandled = true;
      var rect = toggleBtn.getBoundingClientRect();
      drag = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        initialLeft: rect.left,
        initialTop: rect.top,
        hasMoved: false
      };
      try { toggleBtn.setPointerCapture(e.pointerId); } catch { /* Ignore unsupported pointer capture. */ }
    });

    toggleBtn.addEventListener('pointermove', function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      var dx = e.clientX - drag.startX;
      var dy = e.clientY - drag.startY;
      if (!drag.hasMoved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
        drag.hasMoved = true;
        toggleBtn.classList.add('is-dragging');
        if (isOpenFn()) setOpenState(false);
      }
      if (drag.hasMoved) {
        var c = clampPosition(toggleBtn, drag.initialLeft + dx, drag.initialTop + dy);
        toggleBtn.style.left = c.x + 'px';
        toggleBtn.style.top = c.y + 'px';
        toggleBtn.style.right = 'auto';
        toggleBtn.style.bottom = 'auto';
      }
    });

    function endDrag(e) {
      if (!drag || drag.id !== e.pointerId) return;
      var moved = drag.hasMoved;
      try {
        if (toggleBtn.hasPointerCapture(e.pointerId)) {
          toggleBtn.releasePointerCapture(e.pointerId);
        }
      } catch { /* Ignore unsupported pointer release. */ }
      toggleBtn.classList.remove('is-dragging');
      drag = null;

      if (moved) {
        justDragged = true;
        setTimeout(function () { justDragged = false; }, 100);
        var rect = toggleBtn.getBoundingClientRect();
        try {
          localStorage.setItem(CHAT_POS_KEY, JSON.stringify({ x: rect.left, y: rect.top }));
        } catch { /* Ignore storage quota errors. */ }
      } else {
        setOpenState(!isOpenFn());
      }
    }

    toggleBtn.addEventListener('pointerup', endDrag);
    toggleBtn.addEventListener('pointercancel', endDrag);

    toggleBtn.addEventListener('click', function (e) {
      if (justDragged) {
        e.preventDefault();
        return;
      }
      if (!pointerHandled) {
        setOpenState(!isOpenFn());
      }
      pointerHandled = false;
    });

    toggleBtn.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpenState(!isOpenFn());
      }
    });

    window.addEventListener('resize', function () {
      if (toggleBtn.style.left && toggleBtn.style.left !== 'auto') {
        var rect = toggleBtn.getBoundingClientRect();
        var c = clampPosition(toggleBtn, rect.left, rect.top);
        toggleBtn.style.left = c.x + 'px';
        toggleBtn.style.top = c.y + 'px';
      }
      if (isOpenFn() && typeof onResizeWhenOpen === 'function') {
        onResizeWhenOpen();
      }
    });
  }

  function confirmCloseSession(onConfirm) {
    if (window.Swal && typeof window.Swal.fire === 'function') {
      window.Swal.fire({
        icon: 'question',
        title: 'Akhiri tampilan sesi chat?',
        text: 'Draf dan tampilan pesan di widget akan dibersihkan (riwayat di server Admin tetap tersimpan).',
        showCancelButton: true,
        confirmButtonText: 'Tutup & Bersihkan',
        cancelButtonText: 'Batal',
        confirmButtonColor: '#d71920',
        reverseButtons: true
      }).then(function (res) {
        if (res.isConfirmed) onConfirm();
      });
    } else if (window.confirm('Tutup & bersihkan tampilan sesi chat? Draf akan dihapus (riwayat di server tetap aman).')) {
      onConfirm();
    } else {
      // User declined clearing the chat session.
    }
  }

  window.DlsSupportChatHelpers = {
    CACHE_KEY: CACHE_KEY,
    CACHE_TTL_MS: CACHE_TTL_MS,
    CHAT_POS_KEY: CHAT_POS_KEY,
    readCache: readCache,
    writeCache: writeCache,
    requestApi: requestApi,
    formatTime: formatTime,
    positionChatBox: positionChatBox,
    createMessageRow: createMessageRow,
    clampPosition: clampPosition,
    bindDraggableLauncher: bindDraggableLauncher,
    confirmCloseSession: confirmCloseSession
  };
})();
