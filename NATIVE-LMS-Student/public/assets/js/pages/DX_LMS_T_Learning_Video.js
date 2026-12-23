/**
 * Locked Video & Embed Player controller for the Student Learning workspace:
 * fullscreen/modal toggle, localStorage resume tracking, seek guard, and playback state.
 */
(function () {
    'use strict';

    function fmtTime(sec) {
        var total = Math.max(0, Math.floor(Number(sec) || 0));
        var m = Math.floor(total / 60);
        var s = total % 60;
        return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }

    function bindVideoExpand(wrap) {
        var fsBtn = wrap.querySelector('[data-dls-video-fs]');
        var fsIcon = wrap.querySelector('[data-dls-video-fs-icon]');
        var fsLabel = wrap.querySelector('[data-dls-video-fs-label]');
        if (!fsBtn) return;

        function syncExpandState() {
            var isExpanded = wrap.classList.contains('dls-video-modal-open') || document.fullscreenElement === wrap;
            if (fsIcon) fsIcon.textContent = isExpanded ? 'fullscreen_exit' : 'fullscreen';
            if (fsLabel) fsLabel.textContent = isExpanded ? 'Perkecil' : 'Perbesar';
            fsBtn.setAttribute('title', isExpanded ? 'Keluar Layar Penuh' : 'Perbesar Layar');
            fsBtn.setAttribute('aria-label', isExpanded ? 'Keluar Layar Penuh' : 'Perbesar Layar');
        }

        function closeExpand() {
            wrap.classList.remove('dls-video-modal-open');
            document.documentElement.style.overflow = '';
            if (document.fullscreenElement === wrap && document.exitFullscreen) {
                void document.exitFullscreen().catch(function () {});
            }
            syncExpandState();
        }

        fsBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            var isCurrentlyOpen = wrap.classList.contains('dls-video-modal-open') || document.fullscreenElement === wrap;
            if (isCurrentlyOpen) {
                closeExpand();
            } else {
                wrap.classList.add('dls-video-modal-open');
                document.documentElement.style.overflow = 'hidden';
                if (wrap.requestFullscreen) {
                    void wrap.requestFullscreen().catch(function () {});
                }
                syncExpandState();
            }
        });

        document.addEventListener('fullscreenchange', function () {
            if (document.fullscreenElement !== wrap && wrap.classList.contains('dls-video-modal-open')) {
                wrap.classList.remove('dls-video-modal-open');
                document.documentElement.style.overflow = '';
            }
            syncExpandState();
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && wrap.classList.contains('dls-video-modal-open')) {
                closeExpand();
            }
        });
    }

    function initNativeLockedVideos() {
        document.querySelectorAll('[data-dls-locked-video]').forEach(function (wrap) {
            var video = wrap.querySelector('video');
            var centerBtn = wrap.querySelector('[data-dls-video-center-play]');
            var toggleBtn = wrap.querySelector('[data-dls-video-toggle]');
            var restartBtn = wrap.querySelector('[data-dls-video-restart]');
            var toggleIcon = wrap.querySelector('[data-dls-video-toggle-icon]');
            var toggleLabel = wrap.querySelector('[data-dls-video-toggle-label]');
            var progressBar = wrap.querySelector('[data-dls-video-progress]');
            var timeEl = wrap.querySelector('[data-dls-video-time]');
            if (!video) return;

            var maxWatched = 0;
            var query = new URLSearchParams(window.location.search);
            var positionKey = 'dls_video_position_v1:' + [query.get('id') || '', query.get('session_id') || '', query.get('material_index') || ''].join(':');
            var savedPosition = 0;
            try { savedPosition = Math.max(0, Number(localStorage.getItem(positionKey)) || 0); } catch (_) {}

            function savePosition() {
                if (!Number.isFinite(video.currentTime) || video.currentTime < 1) return;
                try { localStorage.setItem(positionKey, String(Math.floor(video.currentTime))); } catch (_) {}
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
                    void video.play().catch(function () {});
                } else {
                    video.pause();
                }
            }

            if (centerBtn) centerBtn.addEventListener('click', togglePlay);
            if (toggleBtn) toggleBtn.addEventListener('click', togglePlay);
            if (restartBtn) {
                restartBtn.addEventListener('click', function () {
                    maxWatched = 0;
                    try { localStorage.removeItem(positionKey); } catch (_) {}
                    video.currentTime = 0;
                    void video.play().catch(function () {});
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
            video.addEventListener('ended', function () {
                try { localStorage.removeItem(positionKey); } catch (_) {}
            });
            window.addEventListener('pagehide', savePosition);

            video.addEventListener('seeking', function () {
                if (video.currentTime > maxWatched + 0.5) {
                    video.currentTime = maxWatched;
                }
            });

            video.addEventListener('ratechange', function () {
                if (video.playbackRate !== 1) video.playbackRate = 1;
            });

            wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });
            wrap.addEventListener('keydown', function (e) {
                if (['ArrowRight', 'ArrowLeft', 'l', 'L', 'j', 'J'].indexOf(e.key) !== -1 || /^[0-9]$/.test(e.key)) {
                    e.preventDefault();
                    e.stopPropagation();
                }
            });

            bindVideoExpand(wrap);
        });
    }

    function initLockedEmbedVideos() {
        document.querySelectorAll('[data-dls-locked-embed]').forEach(function (wrap) {
            var iframe = wrap.querySelector('iframe');
            var btn = wrap.querySelector('[data-dls-embed-toggle]');
            var iconWrap = wrap.querySelector('[data-dls-embed-icon-wrap]');
            var icon = wrap.querySelector('[data-dls-embed-icon]');
            var restartBtn = wrap.querySelector('[data-dls-video-restart]');
            var embedPlayer = null;
            var embedProvider = '';
            if (!iframe || !btn) return;

            var query = new URLSearchParams(window.location.search);
            var positionKey = 'dls_video_position_v1:' + [query.get('id') || '', query.get('session_id') || '', query.get('material_index') || ''].join(':');
            var embedHost = '';
            try { embedHost = new URL(iframe.src).hostname.toLowerCase(); } catch (_) {}

            function startEmbedResume(player, provider) {
                embedPlayer = player;
                embedProvider = provider;
                var saved = 0;
                try { saved = Math.max(0, Number(localStorage.getItem(positionKey)) || 0); } catch (_) {}
                var restored = false;
                var lastSave = 0;
                var poll = window.setInterval(function () {
                    if (provider === 'youtube') {
                        try {
                            var now = player.getCurrentTime();
                            if (Number.isFinite(now) && now > 1 && Date.now() - lastSave > 1800) {
                                localStorage.setItem(positionKey, String(Math.floor(now)));
                                lastSave = Date.now();
                            }
                            if (!restored && saved > 0 && now >= 0) {
                                player.seekTo(saved, true);
                                restored = true;
                            }
                        } catch (_) {}
                    } else {
                        player.getCurrentTime().then(function (now) {
                            if (Number.isFinite(now) && now > 1 && Date.now() - lastSave > 1800) {
                                localStorage.setItem(positionKey, String(Math.floor(now)));
                                lastSave = Date.now();
                            }
                        }).catch(function () {});
                        if (!restored && saved > 0) {
                            player.setCurrentTime(saved).then(function () { restored = true; }).catch(function () { restored = true; });
                        }
                    }
                }, 1000);
                window.addEventListener('pagehide', function () {
                    if (provider === 'youtube') {
                        try { localStorage.setItem(positionKey, String(Math.floor(player.getCurrentTime()))); } catch (_) {}
                    } else {
                        player.getCurrentTime().then(function (now) {
                            if (Number.isFinite(now) && now > 1) localStorage.setItem(positionKey, String(Math.floor(now)));
                        }).catch(function () {});
                    }
                    window.clearInterval(poll);
                }, { once: true });
                return player;
            }

            function syncEmbedPlayState(isPlaying) {
                wrap.setAttribute('data-playing', isPlaying ? '1' : '0');
                if (icon) icon.textContent = isPlaying ? 'pause' : 'play_arrow';
                if (iconWrap) iconWrap.style.opacity = isPlaying ? '0' : '1';
                btn.style.background = 'transparent';
            }

            if (embedHost.indexOf('youtube') !== -1 || embedHost.indexOf('youtu.be') !== -1) {
                window.dlsYouTubePlayers = window.dlsYouTubePlayers || [];
                var initYouTubePlayer = function () {
                    if (!window.YT || !window.YT.Player || iframe.dataset.resumeBound === '1') return;
                    iframe.dataset.resumeBound = '1';
                    new window.YT.Player(iframe, {
                        events: {
                            onReady: function (event) { startEmbedResume(event.target, 'youtube'); syncEmbedPlayState(false); },
                            onStateChange: function (event) {
                                if (event.data === window.YT.PlayerState.PLAYING) syncEmbedPlayState(true);
                                else if (event.data === window.YT.PlayerState.PAUSED || event.data === window.YT.PlayerState.ENDED || event.data === window.YT.PlayerState.CUED) syncEmbedPlayState(false);
                                if (event.data === window.YT.PlayerState.ENDED) {
                                    try { localStorage.removeItem(positionKey); } catch (_) {}
                                }
                            }
                        }
                    });
                };
                if (window.YT && window.YT.Player) {
                    initYouTubePlayer();
                } else {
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
            } else if (embedHost.indexOf('vimeo') !== -1) {
                var initVimeoPlayer = function () {
                    if (!window.Vimeo || !window.Vimeo.Player || iframe.dataset.resumeBound === '1') return;
                    iframe.dataset.resumeBound = '1';
                    var vimeoPlayer = new window.Vimeo.Player(iframe);
                    vimeoPlayer.ready().then(function () {
                        startEmbedResume(vimeoPlayer, 'vimeo');
                        syncEmbedPlayState(false);
                        vimeoPlayer.on('play', function () { syncEmbedPlayState(true); });
                        vimeoPlayer.on('pause', function () { syncEmbedPlayState(false); });
                        vimeoPlayer.on('ended', function () {
                            syncEmbedPlayState(false);
                            try { localStorage.removeItem(positionKey); } catch (_) {}
                        });
                    }).catch(function () {});
                };
                if (window.Vimeo && window.Vimeo.Player) {
                    initVimeoPlayer();
                } else {
                    var vimeoScript = document.createElement('script');
                    vimeoScript.src = 'https://player.vimeo.com/api/player.js';
                    vimeoScript.onload = initVimeoPlayer;
                    document.head.appendChild(vimeoScript);
                }
            }

            bindVideoExpand(wrap);

            if (restartBtn) {
                restartBtn.addEventListener('click', function () {
                    try { localStorage.removeItem(positionKey); } catch (_) {}
                    if (embedPlayer && embedProvider === 'youtube') {
                        try { embedPlayer.seekTo(0, true); embedPlayer.playVideo(); } catch (_) {}
                        syncEmbedPlayState(true);
                    } else if (embedPlayer && embedProvider === 'vimeo') {
                        embedPlayer.setCurrentTime(0).then(function () { return embedPlayer.play(); }).then(function () {
                            syncEmbedPlayState(true);
                        }).catch(function () {});
                    } else {
                        var src = iframe.getAttribute('src') || '';
                        try {
                            if (src.indexOf('vimeo.com') !== -1) {
                                iframe.contentWindow.postMessage(JSON.stringify({ method: 'setCurrentTime', value: 0 }), '*');
                                iframe.contentWindow.postMessage(JSON.stringify({ method: 'play' }), '*');
                            } else {
                                iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'seekTo', args: [0, true] }), '*');
                                iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'playVideo', args: [] }), '*');
                            }
                        } catch (_) {}
                        syncEmbedPlayState(true);
                    }
                });
            }

            btn.addEventListener('click', function () {
                var isPlaying = wrap.getAttribute('data-playing') === '1';
                var nextPlaying = !isPlaying;
                var src = iframe.getAttribute('src') || '';
                try {
                    if (embedPlayer && embedProvider === 'youtube') {
                        if (nextPlaying) embedPlayer.playVideo(); else embedPlayer.pauseVideo();
                    } else if (embedPlayer && embedProvider === 'vimeo') {
                        if (nextPlaying) embedPlayer.play(); else embedPlayer.pause();
                    } else if (src.indexOf('vimeo.com') !== -1) {
                        iframe.contentWindow.postMessage(JSON.stringify({ method: nextPlaying ? 'play' : 'pause' }), '*');
                    } else {
                        iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: nextPlaying ? 'playVideo' : 'pauseVideo', args: [] }), '*');
                    }
                } catch (_) {}
                syncEmbedPlayState(nextPlaying);
            });
            wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        });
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

