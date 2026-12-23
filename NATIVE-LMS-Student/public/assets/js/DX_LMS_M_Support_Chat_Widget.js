(function () {
  var helpers = window.DlsSupportChatHelpers;
  if (!helpers) return;

  // Initializes the floating admin support chat widget (local cache, SSE + polling fallback, draggable launcher).
  function initSupportChatWidget() {
    var root = document.getElementById('dlsSupportChatRoot');
    if (!root || root.dataset.initialized === '1') return;
    root.dataset.initialized = '1';

    var toggleBtn = document.getElementById('dlsSupportToggleBtn');
    var chatBox = document.getElementById('dlsSupportChatBox');
    var minimizeBtn = document.getElementById('dlsSupportMinimizeBtn');
    var closeBtn = document.getElementById('dlsSupportCloseBtn');
    var noticeEl = document.getElementById('dlsSupportNotice');
    var messagesWrap = document.getElementById('dlsSupportMessages');
    var messageListEl = document.getElementById('dlsSupportMessageList');
    var form = document.getElementById('dlsSupportForm');
    var input = document.getElementById('dlsSupportInput');
    var sendBtn = document.getElementById('dlsSupportSendBtn');
    var avatarDot = document.getElementById('dlsSupportAvatarDot');
    var launcherDot = document.getElementById('dlsSupportLauncherDot');
    var unreadBadge = document.getElementById('dlsSupportUnreadBadge');
    var topicButtons = root.querySelectorAll('.dls-chat-topic-btn');

    if (!toggleBtn || !chatBox) return;

    var metaBase = document.querySelector('meta[name="dls-api-base"]');
    var apiBase = String(root.getAttribute('data-api-base') || (metaBase ? metaBase.getAttribute('content') : '') || '');
    while (apiBase.endsWith('/')) apiBase = apiBase.slice(0, -1);

    var isOpen = false;
    var isSending = false;
    var isFetching = false;
    var lastId = 0;
    var unreadCount = 0;
    var renderedIds = new Set();
    var sseSource = null;
    var pollTimer = null;

    var cache = { lastActivityAt: 0, cutoffAt: 0, messages: [] };
    var closeTimer = null;

    function persistCache() {
      helpers.writeCache(cache);
    }

    function clearExpiredCacheIfNeeded() {
      if (cache.lastActivityAt > 0 && Date.now() - cache.lastActivityAt >= helpers.CACHE_TTL_MS) {
        cache.cutoffAt = Date.now();
        cache.lastActivityAt = 0;
        cache.messages = [];
        renderedIds.clear();
        if (messageListEl) messageListEl.innerHTML = '';
        persistCache();
        return true;
      }
      return false;
    }

    function touchActivity() {
      cache.lastActivityAt = Date.now();
      persistCache();
    }

    function showNotice(text, isError) {
      if (!noticeEl) return;
      if (!text) {
        noticeEl.style.display = 'none';
        noticeEl.textContent = '';
        noticeEl.classList.remove('is-error');
        return;
      }
      noticeEl.textContent = text;
      noticeEl.style.display = 'block';
      noticeEl.classList.toggle('is-error', Boolean(isError));
    }

    // Opens/closes the chat window with animated transition and starts real-time syncing when opened.
    function setOpenState(nextOpen) {
      isOpen = Boolean(nextOpen);
      if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
      }

      chatBox.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
      toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      toggleBtn.classList.toggle('is-active', isOpen);

      if (isOpen) {
        helpers.positionChatBox(toggleBtn, chatBox);
        chatBox.classList.remove('is-closing');
        chatBox.style.display = 'flex';
        void chatBox.offsetWidth;
        chatBox.classList.add('is-opening');

        unreadCount = 0;
        updateUnreadBadge();
        void syncMessages(true);
        void startRealtime();
        setTimeout(function () {
          scrollToBottom();
          if (input) input.focus();
        }, 40);
      } else {
        if (chatBox.style.display === 'none') return;
        chatBox.classList.remove('is-opening');
        void chatBox.offsetWidth;
        chatBox.classList.add('is-closing');
        closeTimer = setTimeout(function () {
          closeTimer = null;
          if (!isOpen) {
            chatBox.style.display = 'none';
            chatBox.classList.remove('is-closing');
          }
        }, 260);
      }
    }

    window.openStudentSupportChat = function () {
      setOpenState(true);
    };

    function updateUnreadBadge() {
      if (!unreadBadge) return;
      if (unreadCount > 0 && !isOpen) {
        unreadBadge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
        unreadBadge.style.display = 'inline-flex';
      } else {
        unreadBadge.style.display = 'none';
      }
    }

    function updatePresence(presence) {
      var online = Boolean(presence && presence.online);
      if (avatarDot) avatarDot.classList.toggle('is-online', online);
      if (launcherDot) launcherDot.classList.toggle('is-online', online);
    }

    function scrollToBottom() {
      if (!messagesWrap) return;
      messagesWrap.scrollTop = messagesWrap.scrollHeight;
    }

    // Appends a single deduplicated message bubble (respecting the idle cutoff timestamp) and scrolls down.
    function appendMessage(msg, fromCache) {
      if (!msg || !messageListEl) return;
      var rawId = Number(msg.message_id || msg.id || 0);
      var msgTime = msg.created_at ? new Date(msg.created_at).getTime() : Date.now();
      if (!fromCache && cache.cutoffAt > 0 && msgTime > 0 && msgTime < cache.cutoffAt) {
        if (rawId > lastId) lastId = rawId;
        return;
      }

      if (rawId > 0 && renderedIds.has(rawId)) return;
      if (rawId > 0) {
        renderedIds.add(rawId);
        if (rawId > lastId) lastId = rawId;
      }

      if (!fromCache) {
        cache.messages.push(msg);
        touchActivity();
      }

      messageListEl.appendChild(helpers.createMessageRow(msg));
      scrollToBottom();
    }

    // Fetches incremental messages after lastId and optionally marks admin replies read.
    async function syncMessages(markRead) {
      if (!apiBase) {
        showNotice('Endpoint chat belum dikonfigurasi.', true);
        return;
      }
      if (isFetching) return;
      isFetching = true;
      try {
        var params = new URLSearchParams();
        if (lastId > 0) params.set('after_id', String(lastId));
        if (markRead) params.set('mark_read', '1');

        var res = await helpers.requestApi(apiBase + '/support-chat/messages?' + params.toString(), {
          method: 'GET',
          headers: { Accept: 'application/json' }
        });

        if (!res.ok) {
          if (res.status === 401) {
            showNotice('Sesi login belum aktif di server API. Silakan muat ulang halaman.', true);
          } else {
            showNotice('Gagal memuat riwayat chat (' + res.status + ').', true);
          }
          return;
        }

        var payload = await res.json();
        showNotice('', false);

        var nextPresence = payload && (payload.presence || payload.admin_presence);
        if (nextPresence) {
          updatePresence(nextPresence);
        }

        var items = Array.isArray(payload && payload.data)
          ? payload.data
          : (Array.isArray(payload && payload.messages) ? payload.messages : []);
        for (var i = 0; i < items.length; i += 1) {
          appendMessage(items[i]);
        }
      } catch (_err) {
        showNotice('Tidak dapat terhubung ke server chat. Memeriksa ulang...', true);
      } finally {
        isFetching = false;
      }
    }

    // Sends a chat message to the support API, clears the persisted draft, and appends the saved reply.
    async function sendMessageText(rawText) {
      var text = String(rawText || '').trim();
      if (!text || isSending) return;

      if (!apiBase) {
        showNotice('Endpoint chat belum dikonfigurasi.', true);
        return;
      }

      isSending = true;
      cache.cutoffAt = 0;
      if (sendBtn) sendBtn.disabled = true;
      if (input) input.disabled = true;
      topicButtons.forEach(function (b) { b.disabled = true; });

      try {
        var res = await helpers.requestApi(apiBase + '/support-chat/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify({ message_text: text })
        });

        var payload = await res.json().catch(function () { return {}; });
        if (!res.ok) {
          var errMsg = (payload && payload.error && payload.error.message) || payload.message || ('Gagal mengirim pesan (' + res.status + ').');
          showNotice(errMsg, true);
          return;
        }

        showNotice('', false);
        if (input) {
          input.value = '';
          window.DLS_FORM_PERSIST && window.DLS_FORM_PERSIST.clearElement(input);
        }
        var savedMsg = payload && (payload.data || payload.message);
        if (savedMsg) {
          appendMessage(savedMsg);
        } else {
          await syncMessages(true);
        }
      } catch (_err) {
        showNotice('Koneksi terputus saat mengirim pesan.', true);
      } finally {
        isSending = false;
        if (sendBtn) sendBtn.disabled = false;
        topicButtons.forEach(function (b) { b.disabled = false; });
        if (input) {
          input.disabled = false;
          if (isOpen) input.focus();
        }
      }
    }

    function startPollingFallback() {
      if (pollTimer) return;
      pollTimer = setInterval(function () {
        if (document.visibilityState === 'hidden') return;
        void syncMessages(isOpen);
      }, 6000);
    }

    // Connects to the SSE support-chat stream and falls back to 6s polling on repeated errors.
    async function startRealtime() {
      if (!apiBase) return;
      if (typeof window.EventSource !== 'function') {
        startPollingFallback();
        return;
      }
      if (sseSource) return;

      try {
        var streamUrl = apiBase + '/support-chat/stream';
        if (typeof window.dlsGetCrossOriginToken === 'function') {
          var crossToken = await window.dlsGetCrossOriginToken();
          if (crossToken) streamUrl += '?token=' + encodeURIComponent(crossToken);
        }
        sseSource = new EventSource(streamUrl, { withCredentials: true });
        var chatSseErrors = 0;

        sseSource.addEventListener('ready', function (evt) {
          chatSseErrors = 0;
          try {
            var data = JSON.parse(evt.data || '{}');
            var p = data.presence || data.admin_presence;
            if (p) updatePresence(p);
            showNotice('', false);
          } catch (_e) {}
        });

        sseSource.addEventListener('presence', function (evt) {
          try {
            var data = JSON.parse(evt.data || '{}');
            updatePresence(data.presence || data.data || data);
          } catch (_e) {}
        });

        sseSource.addEventListener('message', function (evt) {
          try {
            var msg = JSON.parse(evt.data || '{}');
            appendMessage(msg);
            var isAdminMsg = String(msg.sender_role || '').toUpperCase() !== 'STUDENT';
            if (isAdminMsg && !isOpen) {
              unreadCount += 1;
              updateUnreadBadge();
            } else if (isAdminMsg && isOpen) {
              void syncMessages(true);
            }
          } catch (_e) {}
        });

        sseSource.onerror = function () {
          chatSseErrors += 1;
          if (chatSseErrors >= 3 && sseSource) {
            sseSource.close();
            sseSource = null;
          }
          startPollingFallback();
        };
      } catch (_err) {
        startPollingFallback();
      }
    }

    helpers.bindDraggableLauncher({
      toggleBtn: toggleBtn,
      isOpen: function () { return isOpen; },
      setOpenState: setOpenState,
      onResizeWhenOpen: function () { helpers.positionChatBox(toggleBtn, chatBox); }
    });

    // Clears local chat cache and active SSE stream to start a fresh conversation window.
    function resetLocalChatSession() {
      cache.cutoffAt = Date.now();
      cache.lastActivityAt = 0;
      cache.messages = [];
      renderedIds.clear();
      unreadCount = 0;
      updateUnreadBadge();
      if (messageListEl) messageListEl.innerHTML = '';
      if (input) {
        input.value = '';
        if (window.DLS_FORM_PERSIST && typeof window.DLS_FORM_PERSIST.clearElement === 'function') {
          window.DLS_FORM_PERSIST.clearElement(input);
        }
      }
      showNotice('', false);
      persistCache();
      if (sseSource) {
        try { sseSource.close(); } catch (_e) {}
        sseSource = null;
      }
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }

    if (minimizeBtn) {
      minimizeBtn.addEventListener('click', function () {
        // Perkecil: sembunyikan jendela, tetap simpan draf, riwayat tampilan, & koneksi realtime.
        setOpenState(false);
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        var hasContent = cache.messages.length > 0 || Boolean(input && input.value.trim());
        if (!hasContent) {
          setOpenState(false);
          return;
        }
        helpers.confirmCloseSession(function () {
          resetLocalChatSession();
          setOpenState(false);
        });
      });
    }

    document.addEventListener('keydown', function (evt) {
      if (evt.key === 'Escape' && isOpen) {
        setOpenState(false);
      }
    });

    document.addEventListener('click', function (evt) {
      if (!isOpen) return;
      var target = evt.target;
      if (root.contains(target)) return;
      if (target && target.closest && target.closest('[data-open-support-chat]')) return;
      setOpenState(false);
    });

    if (form) {
      form.addEventListener('submit', function (evt) {
        evt.preventDefault();
        touchActivity();
        void sendMessageText(input ? input.value : '');
      });
    }

    if (input) {
      input.addEventListener('input', function () {
        if (cache.messages.length > 0 || isOpen) touchActivity();
      });
    }

    topicButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var topicText = btn.getAttribute('data-topic') || btn.textContent || '';
        touchActivity();
        void sendMessageText(topicText);
      });
    });

    // Restore cached messages (or clear if inactive >= 15 minutes)
    cache = helpers.readCache();
    for (var cIdx = 0; cIdx < cache.messages.length; cIdx += 1) {
      appendMessage(cache.messages[cIdx], true);
    }

    // Periodically check 15-minute inactivity expiry while widget is alive
    setInterval(function () {
      clearExpiredCacheIfNeeded();
    }, 15000);

    // Initial background presence check & realtime listener
    if (apiBase) {
      helpers.requestApi(apiBase + '/support-chat/presence', {
        method: 'GET',
        headers: { Accept: 'application/json' }
      })
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (payload) {
          var p = payload && (payload.data || payload);
          if (p) updatePresence(p);
        })
        .catch(function () {});

      void startRealtime();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSupportChatWidget);
  } else {
    initSupportChatWidget();
  }
})();
