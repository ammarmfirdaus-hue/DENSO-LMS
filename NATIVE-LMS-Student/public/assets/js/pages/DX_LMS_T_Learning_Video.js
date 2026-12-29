/**
 * Locked Video & Embed Player controller for the Student Learning workspace:
 * fullscreen/modal toggle, localStorage resume tracking, seek guard, and playback state.
 */
(function () {
    'use strict';

    var ATTR_PLAYING = 'data-playing';
    var MODAL_OPEN_CLASS = 'dls-video-modal-open';

    function fmtTime(sec) {
        var total = Math.max(0, Math.floor(Number(sec) || 0));
        var m = Math.floor(total / 60);
        var s = total % 60;
        return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }

    function readSavedPosition(positionKey) {
        try {
            return Math.max(0, Number(localStorage.getItem(positionKey)) || 0);
        } catch {
            /* Storage unavailable in private mode */
            return 0;
        }
    }

    function writeSavedPosition(positionKey, sec) {
        try {
            localStorage.setItem(positionKey, String(Math.floor(sec)));
        } catch {
            /* Ignore storage quota errors */
        }
    }

    function clearSavedPosition(positionKey) {
        try {
            localStorage.removeItem(positionKey);
        } catch {
            /* Ignore storage access errors */
        }
    }

    function readVideoPositionKey() {
        var query = new URLSearchParams(window.location.search);
        return 'dls_video_position_v1:' + [
            query.get('id') || '',
            query.get('session_id') || '',
            query.get('material_index') || ''
        ].join(':');
    }

    function bindVideoExpand(wrap) {
        var fsBtn = wrap.querySelector('[data-dls-video-fs]');
        var fsIcon = wrap.querySelector('[data-dls-video-fs-icon]');
        var fsLabel = wrap.querySelector('[data-dls-video-fs-label]');
        if (!fsBtn) return;

        function syncExpandState() {
            var isExpanded = wrap.classList.contains(MODAL_OPEN_CLASS) || document.fullscreenElement === wrap;
            if (fsIcon) fsIcon.textContent = isExpanded ? 'fullscreen_exit' : 'fullscreen';
            if (fsLabel) fsLabel.textContent = isExpanded ? 'Perkecil' : 'Perbesar';
            fsBtn.setAttribute('title', isExpanded ? 'Keluar Layar Penuh' : 'Perbesar Layar');
            fsBtn.setAttribute('aria-label', isExpanded ? 'Keluar Layar Penuh' : 'Perbesar Layar');
        }

        function closeExpand() {
            wrap.classList.remove(MODAL_OPEN_CLASS);
            document.documentElement.style.overflow = '';
            if (document.fullscreenElement === wrap && document.exitFullscreen) {
                document.exitFullscreen().catch(() => { /* ignore exit rejection */ });
            }
            syncExpandState();
        }

        fsBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            var isCurrentlyOpen = wrap.classList.contains(MODAL_OPEN_CLASS) || document.fullscreenElement === wrap;
            if (isCurrentlyOpen) {
                closeExpand();
            } else {
                wrap.classList.add(MODAL_OPEN_CLASS);
                document.documentElement.style.overflow = 'hidden';
                if (wrap.requestFullscreen) {
                    wrap.requestFullscreen().catch(() => { /* ignore fullscreen rejection */ });
                }
                syncExpandState();
            }
        });

        document.addEventListener('fullscreenchange', function () {
            if (document.fullscreenElement !== wrap && wrap.classList.contains(MODAL_OPEN_CLASS)) {
                wrap.classList.remove(MODAL_OPEN_CLASS);
                document.documentElement.style.overflow = '';
            }
            syncExpandState();
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && wrap.classList.contains(MODAL_OPEN_CLASS)) {
                closeExpand();
            }
        });
    }

    function bindNativeSeekAndKeyGuards(wrap, video, getMaxWatched) {
        video.addEventListener('seeking', function () {
            var allowed = getMaxWatched();
            if (video.currentTime > allowed + 0.5) {
                video.currentTime = allowed;
            }
        });
        video.addEventListener('ratechange', function () {
            if (video.playbackRate !== 1) video.playbackRate = 1;
        });
        wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        wrap.addEventListener('keydown', function (e) {
            if (['ArrowRight', 'ArrowLeft', 'l', 'L', 'j', 'J'].indexOf(e.key) !== -1 || /^\d$/.test(e.key)) {
                e.preventDefault();
                e.stopPropagation();
            }
        });
    }

    function setupNativeLockedVideo(wrap) {
        var video = wrap.querySelector('video');
        if (!video) return;
        var srcEl = video.querySelector('source');
        var srcUrl = (srcEl && srcEl.getAttribute('src')) || video.getAttribute('src') || '';
        if (/\.m3u8(\?|$)/i.test(srcUrl) && !video.canPlayType('application/vnd.apple.mpegurl') && window.Hls && window.Hls.isSupported()) {
            var hls = new window.Hls({ enableWorker: false });
            hls.loadSource(srcUrl);
            hls.attachMedia(video);
        }
        var centerBtn = wrap.querySelector('[data-dls-video-center-play]');
        var toggleBtn = wrap.querySelector('[data-dls-video-toggle]');
        var restartBtn = wrap.querySelector('[data-dls-video-restart]');
        var toggleIcon = wrap.querySelector('[data-dls-video-toggle-icon]');
        var toggleLabel = wrap.querySelector('[data-dls-video-toggle-label]');
        var progressBar = wrap.querySelector('[data-dls-video-progress]');
        var timeEl = wrap.querySelector('[data-dls-video-time]');

        var maxWatched = 0;
        var positionKey = readVideoPositionKey();
        var savedPosition = readSavedPosition(positionKey);

        function savePosition() {
            if (!Number.isFinite(video.currentTime) || video.currentTime < 1) return;
            writeSavedPosition(positionKey, video.currentTime);
        }

        function syncPlayState() {
            var paused = video.paused || video.ended;
            if (centerBtn) centerBtn.style.display = paused ? 'flex' : 'none';
            if (toggleBtn) toggleBtn.style.display = paused ? 'none' : 'inline-flex';
            if (toggleIcon) toggleIcon.textContent = paused ? 'play_arrow' : 'pause';
            if (toggleLabel) toggleLabel.textContent = paused ? 'Putar' : 'Jeda';
        }

        function togglePlay() {
            if (video.paused || video.ended) {
                video.play().catch(() => { /* ignore autoplay block */ });
            } else {
                video.pause();
            }
        }

        if (centerBtn) centerBtn.addEventListener('click', togglePlay);
        if (toggleBtn) toggleBtn.addEventListener('click', togglePlay);
        if (restartBtn) {
            restartBtn.addEventListener('click', function () {
                maxWatched = 0;
                clearSavedPosition(positionKey);
                video.currentTime = 0;
                video.play().catch(() => { /* ignore autoplay block */ });
            });
        }
        video.addEventListener('click', togglePlay);
        video.addEventListener('play', syncPlayState);
        video.addEventListener('pause', syncPlayState);
        video.addEventListener('ended', syncPlayState);
        syncPlayState();

        video.addEventListener('timeupdate', function () {
            if (!video.seeking && video.currentTime - maxWatched <= 1.5 && video.currentTime > maxWatched) {
                maxWatched = video.currentTime;
            }
            var dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
            if (progressBar && dur > 0) {
                progressBar.style.width = Math.min(100, (video.currentTime / dur) * 100).toFixed(2) + '%';
            }
            if (timeEl) timeEl.textContent = fmtTime(video.currentTime) + ' / ' + fmtTime(dur);
            if (Math.floor(video.currentTime) % 2 === 0) savePosition();
        });

        video.addEventListener('loadedmetadata', function () {
            if (savedPosition > 0 && Number.isFinite(video.duration) && savedPosition < video.duration - 2) {
                video.currentTime = savedPosition;
                maxWatched = savedPosition;
            }
            if (timeEl) timeEl.textContent = fmtTime(video.currentTime) + ' / ' + fmtTime(video.duration);
        });
        video.addEventListener('pause', savePosition);
        video.addEventListener('ended', function () { clearSavedPosition(positionKey); });
        window.addEventListener('pagehide', savePosition);

        bindNativeSeekAndKeyGuards(wrap, video, function () { return maxWatched; });
        bindVideoExpand(wrap);
    }

    function initNativeLockedVideos() {
        document.querySelectorAll('[data-dls-locked-video]').forEach(setupNativeLockedVideo);
    }

    function pollYouTubeResume(player, positionKey, state) {
        try {
            var now = player.getCurrentTime();
            if (Number.isFinite(now) && now > 1 && Date.now() - state.lastSave > 1800) {
                writeSavedPosition(positionKey, now);
                state.lastSave = Date.now();
            }
            if (!state.restored && state.saved > 0 && now >= 0) {
                player.seekTo(state.saved, true);
                state.restored = true;
            }
        } catch {
            /* Player not yet ready */
        }
    }

    function pollVimeoResume(player, positionKey, state) {
        player.getCurrentTime().then(function (now) {
            if (Number.isFinite(now) && now > 1 && Date.now() - state.lastSave > 1800) {
                writeSavedPosition(positionKey, now);
                state.lastSave = Date.now();
            }
        }).catch(() => { /* ignore player query errors */ });
        if (!state.restored && state.saved > 0) {
            player.setCurrentTime(state.saved)
                .then(function () { state.restored = true; })
                .catch(function () { state.restored = true; });
        }
    }

    function flushEmbedPositionOnHide(player, provider, positionKey, poll) {
        if (provider === 'youtube') {
            try {
                writeSavedPosition(positionKey, player.getCurrentTime());
            } catch {
                /* Player destroyed before pagehide */
            }
        } else {
            player.getCurrentTime().then(function (now) {
                if (Number.isFinite(now) && now > 1) writeSavedPosition(positionKey, now);
            }).catch(() => { /* ignore exit read errors */ });
        }
        window.clearInterval(poll);
    }

    function startEmbedResume(player, provider, positionKey) {
        var state = {
            saved: readSavedPosition(positionKey),
            restored: false,
            lastSave: 0
        };
        var poll = window.setInterval(function () {
            if (provider === 'youtube') {
                pollYouTubeResume(player, positionKey, state);
            } else {
                pollVimeoResume(player, positionKey, state);
            }
        }, 1000);
        window.addEventListener('pagehide', function () {
            flushEmbedPositionOnHide(player, provider, positionKey, poll);
        }, { once: true });
        return player;
    }

    function syncEmbedPlayUi(wrap, btn, iconWrap, icon, isPlaying) {
        wrap.setAttribute(ATTR_PLAYING, isPlaying ? '1' : '0');
        if (icon) icon.textContent = isPlaying ? 'pause' : 'play_arrow';
        if (iconWrap) iconWrap.style.opacity = isPlaying ? '0' : '1';
        btn.style.background = 'transparent';
    }

    function setupYouTubeEmbed(iframe, positionKey, onReadyPlayer, syncUi) {
        window.dlsYouTubePlayers = window.dlsYouTubePlayers || [];
        function initYouTubePlayer() {
            if (!window.YT || !window.YT.Player || iframe.dataset.resumeBound === '1') return;
            iframe.dataset.resumeBound = '1';
            iframe._dlsYtPlayer = new window.YT.Player(iframe, {
                events: {
                    onReady: function (event) {
                        onReadyPlayer(startEmbedResume(event.target, 'youtube', positionKey), 'youtube');
                        syncUi(false);
                    },
                    onStateChange: function (event) {
                        var PS = window.YT.PlayerState;
                        if (event.data === PS.PLAYING) {
                            syncUi(true);
                        } else if (event.data === PS.PAUSED || event.data === PS.ENDED || event.data === PS.CUED) {
                            syncUi(false);
                        } else {
                            /* Unstarted or buffering state */
                        }
                        if (event.data === PS.ENDED) {
                            clearSavedPosition(positionKey);
                        }
                    }
                }
            });
        }
        if (window.YT && window.YT.Player) {
            initYouTubePlayer();
            return;
        }
        window.dlsYouTubePlayers.push(initYouTubePlayer);
        if (!window.dlsYouTubeApiLoading) {
            window.dlsYouTubeApiLoading = true;
            var previousYouTubeReady = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = function () {
                if (typeof previousYouTubeReady === 'function') previousYouTubeReady();
                window.dlsYouTubePlayers.forEach(function (init) { init(); });
            };
            var ytScript = document.createElement('script');
            ytScript.src = 'https://www.youtube.com/iframe_api';
            document.head.appendChild(ytScript);
        }
    }

    function setupVimeoEmbed(iframe, positionKey, onReadyPlayer, syncUi) {
        function initVimeoPlayer() {
            if (!window.Vimeo || !window.Vimeo.Player || iframe.dataset.resumeBound === '1') return;
            iframe.dataset.resumeBound = '1';
            var vimeoPlayer = new window.Vimeo.Player(iframe);
            vimeoPlayer.ready().then(function () {
                onReadyPlayer(startEmbedResume(vimeoPlayer, 'vimeo', positionKey), 'vimeo');
                syncUi(false);
                vimeoPlayer.on('play', function () { syncUi(true); });
                vimeoPlayer.on('pause', function () { syncUi(false); });
                vimeoPlayer.on('ended', function () {
                    syncUi(false);
                    clearSavedPosition(positionKey);
                });
            }).catch(() => { /* Vimeo API initialization optional */ });
        }
        if (window.Vimeo && window.Vimeo.Player) {
            initVimeoPlayer();
            return;
        }
        var vimeoScript = document.createElement('script');
        vimeoScript.src = 'https://player.vimeo.com/api/player.js';
        vimeoScript.onload = initVimeoPlayer;
        document.head.appendChild(vimeoScript);
    }

    function sendEmbedRestartCommand(iframe, embedPlayer, embedProvider, syncUi) {
        if (embedPlayer && embedProvider === 'youtube') {
            try {
                embedPlayer.seekTo(0, true);
                embedPlayer.playVideo();
            } catch {
                /* Fallback ignored if YouTube player unavailable */
            }
            syncUi(true);
            return;
        }
        if (embedPlayer && embedProvider === 'vimeo') {
            embedPlayer.setCurrentTime(0)
                .then(function () { return embedPlayer.play(); })
                .then(function () { syncUi(true); })
                .catch(() => { /* ignore Vimeo seek rejection */ });
            return;
        }
        var src = iframe.getAttribute('src') || '';
        try {
            if (src.indexOf('vimeo.com') !== -1) {
                iframe.contentWindow.postMessage(JSON.stringify({ method: 'setCurrentTime', value: 0 }), '*');
                iframe.contentWindow.postMessage(JSON.stringify({ method: 'play' }), '*');
            } else {
                iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'seekTo', args: [0, true] }), '*');
                iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'playVideo', args: [] }), '*');
            }
        } catch {
            /* Ignore cross-origin postMessage restrictions */
        }
        syncUi(true);
    }

    function toggleReadyEmbedPlayer(embedPlayer, embedProvider, nextPlaying) {
        if (embedProvider === 'youtube') {
            if (nextPlaying) embedPlayer.playVideo();
            else embedPlayer.pauseVideo();
            return true;
        }
        if (embedProvider === 'vimeo') {
            if (nextPlaying) embedPlayer.play();
            else embedPlayer.pause();
            return true;
        }
        return false;
    }

    function sendEmbedPlayToggle(iframe, embedPlayer, embedProvider, nextPlaying) {
        var src = iframe.getAttribute('src') || '';
        try {
            if (embedPlayer && toggleReadyEmbedPlayer(embedPlayer, embedProvider, nextPlaying)) {
                return;
            }
            var payload = src.indexOf('vimeo.com') !== -1
                ? { method: nextPlaying ? 'play' : 'pause' }
                : { event: 'command', func: nextPlaying ? 'playVideo' : 'pauseVideo', args: [] };
            iframe.contentWindow.postMessage(JSON.stringify(payload), '*');
        } catch {
            /* Ignore cross-origin postMessage restrictions */
        }
    }

    function parseEmbedHost(url) {
        try {
            return new URL(url).hostname.toLowerCase();
        } catch {
            /* Relative or malformed embed URL */
            return '';
        }
    }

    function setupLockedEmbedVideo(wrap) {
        var iframe = wrap.querySelector('iframe');
        var btn = wrap.querySelector('[data-dls-embed-toggle]');
        if (!iframe || !btn) return;
        var iconWrap = wrap.querySelector('[data-dls-embed-icon-wrap]');
        var icon = wrap.querySelector('[data-dls-embed-icon]');
        var restartBtn = wrap.querySelector('[data-dls-video-restart]');
        var embedPlayer = null;
        var embedProvider = '';

        var positionKey = readVideoPositionKey();
        var embedHost = parseEmbedHost(iframe.src);

        function syncUi(isPlaying) {
            syncEmbedPlayUi(wrap, btn, iconWrap, icon, isPlaying);
        }

        function setReadyPlayer(player, provider) {
            embedPlayer = player;
            embedProvider = provider;
        }

        if (embedHost.indexOf('youtube') !== -1 || embedHost.indexOf('youtu.be') !== -1) {
            setupYouTubeEmbed(iframe, positionKey, setReadyPlayer, syncUi);
        } else if (embedHost.indexOf('vimeo') !== -1) {
            setupVimeoEmbed(iframe, positionKey, setReadyPlayer, syncUi);
        } else {
            /* Generic iframe embed without custom JS API */
        }

        bindVideoExpand(wrap);

        if (restartBtn) {
            restartBtn.addEventListener('click', function () {
                clearSavedPosition(positionKey);
                sendEmbedRestartCommand(iframe, embedPlayer, embedProvider, syncUi);
            });
        }

        btn.addEventListener('click', function () {
            var isPlaying = wrap.getAttribute(ATTR_PLAYING) === '1';
            var nextPlaying = !isPlaying;
            sendEmbedPlayToggle(iframe, embedPlayer, embedProvider, nextPlaying);
            syncUi(nextPlaying);
        });
        wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }

    function initLockedEmbedVideos() {
        document.querySelectorAll('[data-dls-locked-embed]').forEach(setupLockedEmbedVideo);
    }

    function boot() {
        initNativeLockedVideos();
        initLockedEmbedVideos();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
}());

